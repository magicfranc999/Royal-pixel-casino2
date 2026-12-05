import { PlayerState, RoomSettings } from '../types/casino';

export interface EconomyOutcome {
  notification: string;
  tone: 'info' | 'gold' | 'alert';
  wonGame: boolean;
  eliminated: boolean;
  coinAmount: number;
  needsLoanPrompt?: boolean;
}

export class EconomyManager {
  static getNetWorth(player: Pick<PlayerState, 'balance' | 'debt'>): number {
    return player.balance - player.debt;
  }

  static getAvailableCredit(player: Pick<PlayerState, 'debt'>, settings: RoomSettings): number {
    return Math.max(0, settings.maxDebt - player.debt);
  }

  static checkVictory(player: PlayerState, settings: RoomSettings): boolean {
    if (player.status !== 'active') return false;
    const netWorth = this.getNetWorth(player);
    if (player.debt === 0 && netWorth >= settings.victoryGoal) {
      player.status = 'winner';
      return true;
    }
    return false;
  }

  static placeBet(
    player: PlayerState,
    amount: number,
    _settings: RoomSettings
  ): { ok: boolean; amount: number; notification?: string } {
    if (player.status !== 'active') {
      return { ok: false, amount: 0, notification: 'El jugador no está activo.' };
    }
    const safeBet = Math.round(amount);
    if (safeBet <= 0) {
      return { ok: false, amount: 0, notification: 'Monto de apuesta inválido.' };
    }
    if (player.balance < safeBet) {
      return {
        ok: false,
        amount: 0,
        notification: `Saldo insuficiente ($${player.balance.toLocaleString()}) para apostar $${safeBet.toLocaleString()}.`,
      };
    }
    player.balance -= safeBet;
    return { ok: true, amount: safeBet };
  }

  /**
   * Resolves a finished wager where `betAmount` was already deducted via `placeBet`.
   * - totalPayout === 0 -> Loss (tracks grace rounds & triggers expulsion if bankrupt)
   * - totalPayout === betAmount -> Push (refunds bet without debt retention)
   * - totalPayout > betAmount -> Credits stake + netWin with automatic debt retention
   */
  static resolveWin(
    player: PlayerState,
    betAmount: number,
    totalPayout: number,
    settings: RoomSettings
  ): EconomyOutcome {
    if (player.status !== 'active') {
      return {
        notification: 'El jugador no está activo.',
        tone: 'info',
        wonGame: false,
        eliminated: false,
        coinAmount: 0,
      };
    }

    const safeBet = Math.max(0, Math.round(betAmount));
    const safePayout = Math.max(0, Math.round(totalPayout));

    if (safePayout === 0) {
      return this.recordLossRound(player, safeBet, settings);
    }

    if (safePayout === safeBet) {
      player.balance += safePayout;
      return {
        notification: `Empate (Push) — Se devuelve tu apuesta de $${safeBet.toLocaleString()}.`,
        tone: 'info',
        wonGame: false,
        eliminated: false,
        coinAmount: 0,
      };
    }

    if (safePayout < safeBet) {
      // Partial return
      player.balance += safePayout;
      return {
        notification: `Recuperaste $${safePayout.toLocaleString()} de tu apuesta de $${safeBet.toLocaleString()}.`,
        tone: 'info',
        wonGame: false,
        eliminated: false,
        coinAmount: 0,
      };
    }

    // Net positive win: return original stake, then apply automatic debt retention on netWin
    player.balance += safeBet;
    const netWin = safePayout - safeBet;
    return this.applyWin(player, netWin, settings);
  }

  static recordLossRound(
    player: PlayerState,
    lostAmount: number,
    settings: RoomSettings
  ): EconomyOutcome {
    if (player.status !== 'active') {
      return {
        notification: 'El jugador no está activo.',
        tone: 'info',
        wonGame: false,
        eliminated: false,
        coinAmount: 0,
      };
    }

    const atMaxDebt = player.debt >= settings.maxDebt;
    if (atMaxDebt) {
      player.roundsWithoutPayment += 1;
    }

    const noBalanceNoCredit = player.balance <= 0 && atMaxDebt;
    const graceExhausted = atMaxDebt && player.roundsWithoutPayment >= settings.graceRounds;

    if (noBalanceNoCredit || graceExhausted) {
      player.status = 'eliminated';
      return {
        notification:
          graceExhausted && player.balance > 0
            ? `Agotaste tus ${settings.graceRounds} rondas de gracia sin amortizar. ¡Expulsado!`
            : 'Saldo en $0 y crédito agotado. ¡El guardia te escolta a la salida!',
        tone: 'alert',
        wonGame: false,
        eliminated: true,
        coinAmount: 0,
      };
    }

    if (player.balance <= 0 && !atMaxDebt) {
      const creditLeft = this.getAvailableCredit(player, settings);
      return {
        notification: `Saldo en $0. Tienes $${creditLeft.toLocaleString()} disponibles en el Cajero.`,
        tone: 'alert',
        wonGame: false,
        eliminated: false,
        coinAmount: 0,
        needsLoanPrompt: true,
      };
    }

    if (atMaxDebt) {
      const remainingGrace = Math.max(0, settings.graceRounds - player.roundsWithoutPayment);
      return {
        notification: `Sin premio (-$${lostAmount.toLocaleString()}). Tope de deuda: ${remainingGrace} rondas de gracia.`,
        tone: 'alert',
        wonGame: false,
        eliminated: false,
        coinAmount: 0,
      };
    }

    return {
      notification: `Sin premio (-$${lostAmount.toLocaleString()}). Saldo: $${player.balance.toLocaleString()}`,
      tone: 'info',
      wonGame: false,
      eliminated: false,
      coinAmount: 0,
    };
  }

  static applyWin(player: PlayerState, netWin: number, settings: RoomSettings): EconomyOutcome {
    if (player.status !== 'active') {
      return {
        notification: 'El jugador no está activo.',
        tone: 'info',
        wonGame: false,
        eliminated: false,
        coinAmount: 0,
      };
    }

    const safeWin = Math.max(0, Math.round(netWin));
    if (safeWin === 0) {
      return {
        notification: 'Sin ganancia neta en esta ronda.',
        tone: 'info',
        wonGame: false,
        eliminated: false,
        coinAmount: 0,
      };
    }

    let repayment = 0;
    let credited = safeWin;

    if (player.debt > 0) {
      repayment = Math.min(
        player.debt,
        Math.ceil(safeWin * (settings.repaymentPercentage / 100))
      );
      player.debt -= repayment;
      credited = safeWin - repayment;
      player.balance += credited;
      player.roundsWithoutPayment = 0;
    } else {
      player.balance += safeWin;
      player.roundsWithoutPayment = 0;
    }

    player.totalWins += safeWin;

    const wonGame = this.checkVictory(player, settings);
    if (wonGame) {
      return {
        notification: `¡VICTORIA! Alcanzaste la meta de $${settings.victoryGoal.toLocaleString()} libre de deuda.`,
        tone: 'gold',
        wonGame: true,
        eliminated: false,
        coinAmount: credited > 0 ? credited : safeWin,
      };
    }

    if (repayment > 0) {
      if (player.debt === 0) {
        return {
          notification: `¡Ganaste $${safeWin.toLocaleString()} — $${repayment.toLocaleString()} liquidaron toda tu deuda!`,
          tone: 'gold',
          wonGame: false,
          eliminated: false,
          coinAmount: safeWin,
        };
      }
      return {
        notification: `Ganaste $${safeWin.toLocaleString()} — $${repayment.toLocaleString()} descontados para tu deuda. Restante: $${player.debt.toLocaleString()}`,
        tone: 'gold',
        wonGame: false,
        eliminated: false,
        coinAmount: safeWin,
      };
    }

    if (this.getNetWorth(player) >= settings.victoryGoal && player.debt > 0) {
      return {
        notification: `¡Meta neta alcanzada! Salda tu deuda de $${player.debt.toLocaleString()} en el Cajero para ganar.`,
        tone: 'gold',
        wonGame: false,
        eliminated: false,
        coinAmount: safeWin,
      };
    }

    return {
      notification: `¡Ganaste $${safeWin.toLocaleString()}! Saldo: $${player.balance.toLocaleString()}`,
      tone: 'gold',
      wonGame: false,
      eliminated: false,
      coinAmount: safeWin,
    };
  }

  static applyLoss(player: PlayerState, lossAmount: number, settings: RoomSettings): EconomyOutcome {
    if (player.status !== 'active') {
      return {
        notification: 'El jugador no está activo.',
        tone: 'info',
        wonGame: false,
        eliminated: false,
        coinAmount: 0,
      };
    }

    const safeLoss = Math.max(0, Math.round(lossAmount));
    player.balance = Math.max(0, player.balance - safeLoss);
    return this.recordLossRound(player, safeLoss, settings);
  }

  static applyRetention(player: PlayerState, settings: RoomSettings): EconomyOutcome {
    if (player.status !== 'active') {
      return {
        notification: 'El jugador no está activo.',
        tone: 'info',
        wonGame: false,
        eliminated: false,
        coinAmount: 0,
      };
    }

    if (player.debt <= 0) {
      return {
        notification: 'No tienes deuda activa para aplicar retención.',
        tone: 'info',
        wonGame: false,
        eliminated: false,
        coinAmount: 0,
      };
    }

    if (player.balance <= 0) {
      if (player.debt >= settings.maxDebt) {
        player.roundsWithoutPayment += 1;
        if (player.roundsWithoutPayment >= settings.graceRounds || player.balance <= 0) {
          player.status = 'eliminated';
          return {
            notification: 'Sin saldo para cubrir retención con deuda máxima. ¡Expulsado!',
            tone: 'alert',
            wonGame: false,
            eliminated: true,
            coinAmount: 0,
          };
        }
      }
      return {
        notification: 'Saldo en $0. Solicita un préstamo en el Cajero.',
        tone: 'alert',
        wonGame: false,
        eliminated: false,
        coinAmount: 0,
        needsLoanPrompt: true,
      };
    }

    const retentionAmount = Math.min(
      player.debt,
      player.balance,
      Math.max(50, Math.ceil(player.balance * (settings.repaymentPercentage / 100)))
    );

    player.balance -= retentionAmount;
    player.debt -= retentionAmount;
    player.roundsWithoutPayment = 0;

    const wonGame = this.checkVictory(player, settings);
    if (wonGame) {
      return {
        notification: `Retención de $${retentionAmount.toLocaleString()} saldó tu deuda. ¡GANASTE LA PARTIDA!`,
        tone: 'gold',
        wonGame: true,
        eliminated: false,
        coinAmount: retentionAmount,
      };
    }

    return {
      notification: `Retención aplicada (${settings.repaymentPercentage}%): -$${retentionAmount.toLocaleString()} abonados a tu deuda. Restante: $${player.debt.toLocaleString()}`,
      tone: 'gold',
      wonGame: false,
      eliminated: false,
      coinAmount: 0,
    };
  }

  static requestLoan(
    player: PlayerState,
    requestedAmount: number,
    settings: RoomSettings
  ): { ok: boolean; granted: number; notification: string; tone: 'gold' | 'alert' } {
    if (player.status !== 'active') {
      return {
        ok: false,
        granted: 0,
        notification: 'No puedes solicitar préstamos en este estado.',
        tone: 'alert',
      };
    }

    const available = this.getAvailableCredit(player, settings);
    if (available <= 0) {
      return {
        ok: false,
        granted: 0,
        notification: `Has alcanzado el tope máximo de deuda ($${settings.maxDebt.toLocaleString()}).`,
        tone: 'alert',
      };
    }

    const granted = Math.min(Math.max(0, Math.round(requestedAmount)), available);
    if (granted <= 0) {
      return {
        ok: false,
        granted: 0,
        notification: 'Monto de préstamo inválido.',
        tone: 'alert',
      };
    }

    player.balance += granted;
    player.debt += granted;
    player.totalLoansTaken += granted;

    return {
      ok: true,
      granted,
      notification: `Préstamo de $${granted.toLocaleString()} acreditado. Deuda actual: $${player.debt.toLocaleString()}`,
      tone: 'gold',
    };
  }

  static payDebt(
    player: PlayerState,
    amount: number,
    settings: RoomSettings
  ): { ok: boolean; paid: number; wonGame: boolean; notification: string; tone: 'gold' | 'info' | 'alert' } {
    if (player.status !== 'active') {
      return { ok: false, paid: 0, wonGame: false, notification: 'Jugador inactivo.', tone: 'alert' };
    }
    const paid = Math.min(player.debt, player.balance, Math.max(0, Math.round(amount)));
    if (paid <= 0) {
      return { ok: false, paid: 0, wonGame: false, notification: 'No hay deuda o saldo disponible para abonar.', tone: 'info' };
    }
    player.balance -= paid;
    player.debt -= paid;
    player.roundsWithoutPayment = 0;

    const wonGame = this.checkVictory(player, settings);
    if (wonGame) {
      return {
        ok: true,
        paid,
        wonGame: true,
        notification: `¡Deuda saldada! Alcanzaste la meta de $${settings.victoryGoal.toLocaleString()} y ganaste el casino.`,
        tone: 'gold',
      };
    }

    return {
      ok: true,
      paid,
      wonGame: false,
      notification:
        player.debt === 0
          ? `Abonaste $${paid.toLocaleString()} y saldaste toda tu deuda.`
          : `Abonaste $${paid.toLocaleString()}. Deuda restante: $${player.debt.toLocaleString()}`,
      tone: 'gold',
    };
  }
}
