import { useCallback, useEffect, useMemo, useState } from 'react';

interface VendorDocument extends Document {
  webkitFullscreenElement?: Element | null;
  mozFullScreenElement?: Element | null;
  msFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  mozCancelFullScreen?: () => Promise<void> | void;
  msExitFullscreen?: () => Promise<void> | void;
  webkitFullscreenEnabled?: boolean;
}

interface VendorElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
  mozRequestFullScreen?: () => Promise<void> | void;
  msRequestFullscreen?: () => Promise<void> | void;
}

interface UseFullscreenOptions {
  targetRef?: React.RefObject<HTMLElement | null>;
  lockLandscapeOnMobile?: boolean;
}

function getFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as VendorDocument;
  return (
    doc.fullscreenElement ??
    doc.webkitFullscreenElement ??
    doc.mozFullScreenElement ??
    doc.msFullscreenElement ??
    null
  );
}

function detectIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const isTouchMac = platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return /iPhone|iPad|iPod/i.test(ua) || isTouchMac;
}

function detectStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    window.matchMedia?.('(display-mode: standalone)')?.matches === true
  );
}

function detectMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(pointer: coarse)')?.matches === true ||
    'ontouchstart' in window
  );
}

export function useFullscreen(options: UseFullscreenOptions = {}) {
  const { targetRef, lockLandscapeOnMobile = false } = options;

  const isIos = useMemo(() => detectIosDevice(), []);
  const isStandalone = useMemo(() => detectStandalonePwa(), []);

  const isNativeSupported = useMemo(() => {
    if (typeof document === 'undefined') return false;
    const doc = document as VendorDocument;
    const el = document.documentElement as VendorElement;
    const hasMethod = Boolean(
      el.requestFullscreen ||
        el.webkitRequestFullscreen ||
        el.mozRequestFullScreen ||
        el.msRequestFullscreen
    );
    const enabled = doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled ?? true;
    return hasMethod && enabled !== false;
  }, []);

  const [isNativeFullscreen, setIsNativeFullscreen] = useState<boolean>(() =>
    Boolean(getFullscreenElement())
  );
  const [isImmersiveFallback, setIsImmersiveFallback] = useState<boolean>(false);
  const [iosTipDismissed, setIosTipDismissed] = useState<boolean>(false);

  useEffect(() => {
    const syncState = () => {
      const active = Boolean(getFullscreenElement());
      setIsNativeFullscreen(active);
      if (!active && lockLandscapeOnMobile) {
        try {
          const orientation = screen.orientation as ScreenOrientation & {
            unlock?: () => void;
          };
          orientation?.unlock?.();
        } catch {
          // Ignore orientation unlock errors
        }
      }
    };

    document.addEventListener('fullscreenchange', syncState);
    document.addEventListener('webkitfullscreenchange', syncState);
    document.addEventListener('mozfullscreenchange', syncState);
    document.addEventListener('MSFullscreenChange', syncState);

    return () => {
      document.removeEventListener('fullscreenchange', syncState);
      document.removeEventListener('webkitfullscreenchange', syncState);
      document.removeEventListener('mozfullscreenchange', syncState);
      document.removeEventListener('MSFullscreenChange', syncState);
    };
  }, [lockLandscapeOnMobile]);

  // Apply touch-action & overscroll containment on document root while immersive fallback is active
  useEffect(() => {
    if (!isImmersiveFallback && !isNativeFullscreen) return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.style.overscrollBehavior = 'none';
    body.style.overscrollBehavior = 'none';

    return () => {
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [isImmersiveFallback, isNativeFullscreen]);

  const tryLockLandscape = useCallback(async () => {
    if (!lockLandscapeOnMobile || !detectMobileViewport()) return;
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (mode: 'landscape' | 'landscape-primary' | 'portrait') => Promise<void>;
      };
      if (orientation?.lock) {
        await orientation.lock('landscape');
      }
    } catch {
      // Orientation lock is only supported on select mobile browsers inside fullscreen
    }
  }, [lockLandscapeOnMobile]);

  const enterFullscreen = useCallback(async () => {
    const el = (targetRef?.current ?? document.documentElement) as VendorElement;
    let enteredNative = false;

    if (isNativeSupported && el) {
      try {
        if (el.requestFullscreen) {
          await el.requestFullscreen();
          enteredNative = true;
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
          enteredNative = true;
        } else if (el.mozRequestFullScreen) {
          await el.mozRequestFullScreen();
          enteredNative = true;
        } else if (el.msRequestFullscreen) {
          await el.msRequestFullscreen();
          enteredNative = true;
        }
      } catch {
        enteredNative = false;
      }
    }

    if (enteredNative) {
      setIsNativeFullscreen(true);
      setIsImmersiveFallback(false);
      await tryLockLandscape();
      return true;
    }

    // Fallback: Immersive 100dvh mode (e.g. iOS Safari or iframe-restricted browsers)
    setIsImmersiveFallback(true);
    return false;
  }, [isNativeSupported, targetRef, tryLockLandscape]);

  const exitFullscreen = useCallback(async () => {
    setIsImmersiveFallback(false);

    if (getFullscreenElement()) {
      const doc = document as VendorDocument;
      try {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        } else if (doc.mozCancelFullScreen) {
          await doc.mozCancelFullScreen();
        } else if (doc.msExitFullscreen) {
          await doc.msExitFullscreen();
        }
      } catch {
        // Ignore fullscreen exit errors
      }
    }

    if (lockLandscapeOnMobile) {
      try {
        const orientation = screen.orientation as ScreenOrientation & {
          unlock?: () => void;
        };
        orientation?.unlock?.();
      } catch {
        // Ignore unlock errors
      }
    }
  }, [lockLandscapeOnMobile]);

  const toggleFullscreen = useCallback(async () => {
    if (isNativeFullscreen || isImmersiveFallback) {
      await exitFullscreen();
    } else {
      await enterFullscreen();
    }
  }, [isNativeFullscreen, isImmersiveFallback, enterFullscreen, exitFullscreen]);

  const isFullscreen = isNativeFullscreen || isImmersiveFallback;
  const showIosInstallHint =
    isIos && !isStandalone && !isNativeSupported && isImmersiveFallback && !iosTipDismissed;

  const dismissIosTip = useCallback(() => {
    setIosTipDismissed(true);
  }, []);

  return {
    isFullscreen,
    isNativeFullscreen,
    isImmersiveFallback,
    isNativeSupported,
    isIos,
    showIosInstallHint,
    dismissIosTip,
    enterFullscreen,
    exitFullscreen,
    toggleFullscreen,
  };
}
