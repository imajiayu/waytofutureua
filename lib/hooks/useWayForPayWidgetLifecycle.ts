'use client'

import { useEffect, useRef, useState } from 'react'

import { clientLogger } from '@/lib/logger-client'

/**
 * Shared lifecycle hook for the WayForPay payment widget.
 *
 * Both `WayForPayWidget` (donation flow) and `MarketPaymentWidget` (market
 * checkout flow) ran the exact same script-load + run() + early-detection +
 * mobile-redirect-timeout state machine with 9 mirroring refs. This hook
 * encapsulates that state machine; the widget components only render UI.
 *
 * Invariants:
 *   - 15s script-load timeout, 10s widget-open timeout, 100ms early-detect interval
 *   - duplicate `markAsFailed` suppression via `markedAsFailedRef`
 *   - `widgetEverDetectedRef` semantics: once detected, never reset
 *   - run() is called at most once per effect run, and never after cleanup or
 *     after the 15s timeout has already reported failure (a late script must
 *     not pop up the payment window for an order the UI already gave up on)
 *   - one `<script>` tag per `scriptId`: a tag that is still loading is reused
 *     (StrictMode remount, retry after Back); a failed tag is removed
 *   - every timer is cleared on cleanup
 *   - the 10s "did it open?" check re-inspects the DOM on desktop and mobile
 *     alike before declaring a load failure
 *   - useEffect dependency is `[paymentParams]` only; option callbacks /
 *     error messages are accessed via a ref so locale/closure changes do not
 *     re-run the lifecycle
 */

interface PaymentParams {
  orderReference: string
  returnUrl: string
  currency: string
  [key: string]: unknown
}

export interface WayForPayWidgetLifecycleOptions {
  paymentParams: PaymentParams
  /** DOM id used on the injected `<script>` tag — must differ between two widgets to avoid collision. */
  scriptId: string
  /** Log category for `clientLogger` calls produced inside the hook. */
  logCategory: 'WIDGET:WAYFORPAY' | 'WIDGET:MARKET'
  /** Server Action that flips the order/donation row to `widget_load_failed`. */
  markAsFailed: (orderReference: string) => Promise<unknown>
  /** Localized strings rendered by `setError(...)` in the various failure branches. */
  errorMessages: {
    paymentLoadFailed: string
    paymentFailed: string
    networkError: string
    popupBlocked: string
    /** WayForPay used `errors.serverError`; Market used `errors.paymentLoadFailed`. */
    initializationFailedFallback: string
  }
}

export interface WayForPayWidgetLifecycleResult {
  isLoading: boolean
  error: string | null
  isRedirecting: boolean
}

declare global {
  interface Window {
    Wayforpay: any
  }
}

/** Detect mobile devices (iOS/Android/etc.) — original implementation byte-equal. */
export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  // Detect iOS devices
  const isIOS =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  // Detect Android and other mobile devices
  const isAndroid = /Android/.test(navigator.userAgent)
  const isMobileUA = /Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)

  return isIOS || isAndroid || isMobileUA
}

export function useWayForPayWidgetLifecycle(
  options: WayForPayWidgetLifecycleOptions
): WayForPayWidgetLifecycleResult {
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isRedirecting, setIsRedirecting] = useState(false)

  const errorRef = useRef<string | null>(null)
  const scriptLoadTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const widgetOpenCheckTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mobileRedirectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const earlyDetectionIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const hasRedirectedRef = useRef(false)
  const widgetOpenedRef = useRef(false)
  const widgetEverDetectedRef = useRef(false)
  const widgetCheckCompletedRef = useRef(false)
  const markedAsFailedRef = useRef(false)

  // Keep latest options in a ref so the lifecycle effect can stay
  // dependency-stable on `paymentParams` only.
  const optionsRef = useRef(options)
  optionsRef.current = options

  // Mirror error into errorRef for setTimeout closures (Market widget pattern).
  useEffect(() => {
    errorRef.current = error
  }, [error])

  useEffect(() => {
    const { paymentParams } = optionsRef.current

    // Set by cleanup (unmount, paymentParams change, StrictMode's simulated
    // remount). Nothing scheduled by a torn-down run may call run() or mark the
    // order as failed — otherwise a script that finishes loading after the user
    // switched project / closed the sheet pops up the payment window for the
    // abandoned order.
    let disposed = false
    // The 15s load timeout has already reported failure (error shown, order
    // marked widget_load_failed, Back button visible). A script that arrives
    // later must not open the widget on top of that state.
    let scriptTimedOut = false
    let detachScriptListeners: (() => void) | null = null

    // Every timeout of this run goes through `schedule` so cleanup can clear them
    // all and a callback that was already queued still checks `disposed`.
    const pendingTimeouts = new Set<ReturnType<typeof setTimeout>>()
    const schedule = (fn: () => void, ms: number) => {
      const id = setTimeout(() => {
        pendingTimeouts.delete(id)
        if (!disposed) fn()
      }, ms)
      pendingTimeouts.add(id)
      return id
    }

    const stopEarlyDetection = () => {
      if (earlyDetectionIntervalRef.current) {
        clearInterval(earlyDetectionIntervalRef.current)
        earlyDetectionIntervalRef.current = null
      }
    }

    const markAsFailed = async (reason: string) => {
      if (markedAsFailedRef.current) return
      markedAsFailedRef.current = true
      const { logCategory, markAsFailed: doMark, paymentParams: pp } = optionsRef.current
      clientLogger.warn(logCategory, 'Marking as widget_load_failed', { reason })

      try {
        await doMark(pp.orderReference)
      } catch (err) {
        clientLogger.error(logCategory, 'Failed to mark as widget_load_failed', {
          error: err instanceof Error ? err.message : String(err),
        })
      }
    }

    // Listen for iframe load errors (403, network errors, etc.)
    const handleWindowError = (event: ErrorEvent) => {
      // Check if error is related to WayForPay
      if (event.message && event.message.includes('wayforpay')) {
        const { logCategory, errorMessages } = optionsRef.current
        clientLogger.error(logCategory, 'Window error detected', { message: event.message })
        // Only mark as failed if widget was never detected (true load failure)
        if (
          !widgetOpenedRef.current &&
          !hasRedirectedRef.current &&
          !widgetEverDetectedRef.current
        ) {
          setError(errorMessages.paymentLoadFailed)
          setIsLoading(false)
          setIsRedirecting(false)
          markAsFailed(`WayForPay iframe/script error: ${event.message}`)
        }
      }
    }

    // Helper function to check if WayForPay widget is open
    const checkWidgetOpened = () => {
      // WayForPay creates elements with specific classes/ids when widget opens
      const wfpFrame = document.querySelector('iframe[src*="wayforpay"]')
      const wfpOverlay = document.querySelector(
        '.wfp-overlay, .wayforpay-overlay, [class*="wfp-"], [id*="wayforpay"]'
      )
      const wfpPopup = document.querySelector('[class*="wayforpay"], [class*="wfp"]')
      const isOpen = !!(wfpFrame || wfpOverlay || wfpPopup)
      // Once detected, remember it permanently (widget may be closed later by user)
      if (isOpen) {
        widgetEverDetectedRef.current = true
      }
      return isOpen
    }

    window.addEventListener('error', handleWindowError, true)

    const failScriptLoad = (reason: string) => {
      setError(optionsRef.current.errorMessages.paymentLoadFailed)
      setIsLoading(false)
      // Mark donation as widget_load_failed
      markAsFailed(reason)
    }

    // Load WayForPay widget script
    const loadWayForPayScript = () => {
      // Script already executed (an earlier attempt, or the other widget's tag).
      // Defer one tick: StrictMode mounts → unmounts → remounts synchronously,
      // so only the surviving run gets to call run().
      if (window.Wayforpay) {
        schedule(initializeWidget, 0)
        return
      }

      const { scriptId, errorMessages } = optionsRef.current
      let script = document.getElementById(scriptId) as HTMLScriptElement | null

      // Loaded earlier but did not define window.Wayforpay — initializeWidget reports it.
      if (script?.dataset.loaded === 'true') {
        schedule(initializeWidget, 0)
        return
      }

      if (!script) {
        // Check if we're online
        if (!navigator.onLine) {
          setError(errorMessages.networkError)
          setIsLoading(false)
          markAsFailed('User is offline')
          return
        }

        const tag = document.createElement('script')
        tag.src = 'https://secure.wayforpay.com/server/pay-widget.js'
        tag.id = scriptId
        tag.async = true
        // Tag-level bookkeeping that outlives this run: a later run (StrictMode
        // remount, Back → resubmit after a timeout) reuses a tag that is still
        // loading instead of appending a duplicate, and a failed tag is removed
        // so the next attempt downloads it again.
        tag.addEventListener('load', () => {
          tag.dataset.loaded = 'true'
        })
        tag.addEventListener('error', () => tag.remove())
        document.body.appendChild(tag)
        script = tag
      }

      const onLoad = () => {
        if (disposed || scriptTimedOut) return
        if (scriptLoadTimeoutRef.current) {
          clearTimeout(scriptLoadTimeoutRef.current)
        }
        initializeWidget()
      }

      const onError = () => {
        if (disposed || scriptTimedOut) return
        if (scriptLoadTimeoutRef.current) {
          clearTimeout(scriptLoadTimeoutRef.current)
        }
        failScriptLoad('Script load error')
      }

      const loadingScript = script
      loadingScript.addEventListener('load', onLoad)
      loadingScript.addEventListener('error', onError)
      detachScriptListeners = () => {
        loadingScript.removeEventListener('load', onLoad)
        loadingScript.removeEventListener('error', onError)
      }

      // Set timeout for script loading (15 seconds)
      scriptLoadTimeoutRef.current = schedule(() => {
        scriptTimedOut = true
        failScriptLoad('Script load timeout (15s)')
      }, 15000)
    }

    const initializeWidget = () => {
      const { errorMessages, logCategory } = optionsRef.current

      if (!window.Wayforpay) {
        setError(errorMessages.paymentLoadFailed)
        setIsLoading(false)
        markAsFailed('Wayforpay object not found after script load')
        return
      }

      try {
        const wayforpay = new window.Wayforpay()

        // Clear widget opened flag
        widgetOpenedRef.current = false

        wayforpay.run(
          paymentParams,
          // Success callback
          function () {
            widgetOpenedRef.current = true
            if (widgetOpenCheckTimeoutRef.current) {
              clearTimeout(widgetOpenCheckTimeoutRef.current)
            }
            // Redirect is handled by returnUrl in paymentParams
          },
          // Failed callback
          function (response: any) {
            widgetOpenedRef.current = true
            if (widgetOpenCheckTimeoutRef.current) {
              clearTimeout(widgetOpenCheckTimeoutRef.current)
            }
            hasRedirectedRef.current = true
            setError(response.reason || optionsRef.current.errorMessages.paymentFailed)
            setIsLoading(false)
            setIsRedirecting(false)
          },
          // Pending callback
          function (response: any) {
            widgetOpenedRef.current = true
            if (widgetOpenCheckTimeoutRef.current) {
              clearTimeout(widgetOpenCheckTimeoutRef.current)
            }
            if (response && response.orderReference) {
              // User completed payment action, redirect to success page
              hasRedirectedRef.current = true
              if (paymentParams.returnUrl) {
                window.location.href = paymentParams.returnUrl
              }
            }
            // Note: If user closes window without payment, donation stays 'pending'
            // WayForPay will send 'Expired' webhook after timeout period
          }
        )

        // Early detection: check for widget DOM elements frequently
        // Start with immediate check, then every 100ms for the first 2 seconds
        // This helps detect widget opening even if user closes it quickly
        const doEarlyCheck = () => {
          if (checkWidgetOpened()) {
            stopEarlyDetection()
            return true
          }
          return false
        }

        // Immediate check after run() is called
        schedule(doEarlyCheck, 50)
        schedule(doEarlyCheck, 150)

        // Then check every 100ms
        stopEarlyDetection()
        earlyDetectionIntervalRef.current = setInterval(doEarlyCheck, 100)

        // Stop early detection after 2 seconds (widget should definitely be open by then)
        schedule(stopEarlyDetection, 2000)

        // Check if widget opened successfully after a delay (10 seconds)
        // This gives WayForPay time to create its DOM elements
        // IMPORTANT: Skip this check on mobile devices - they use redirect mode and won't have DOM elements
        if (!isMobileDevice()) {
          widgetOpenCheckTimeoutRef.current = schedule(() => {
            stopEarlyDetection()

            // Skip if check already completed
            if (widgetCheckCompletedRef.current) {
              return
            }
            widgetCheckCompletedRef.current = true

            if (!widgetOpenedRef.current && !hasRedirectedRef.current) {
              // First check if widget was ever detected (user may have closed it)
              if (widgetEverDetectedRef.current) {
                widgetOpenedRef.current = true
                // Don't mark as failed - donation stays pending, WayForPay will handle expiration
              } else if (checkWidgetOpened()) {
                // Check DOM for WayForPay elements
                widgetOpenedRef.current = true
              } else {
                // Widget never appeared - true load failure
                clientLogger.error(logCategory, 'Widget failed to open', {
                  message: 'No WayForPay elements detected after timeout',
                })
                setError(optionsRef.current.errorMessages.paymentLoadFailed)
                setIsLoading(false)
                setIsRedirecting(false)
                // Mark donation as widget_load_failed
                markAsFailed('Desktop: Widget not detected in DOM after 10s timeout')
              }
            }
          }, 10000)
        }

        // On mobile devices, show redirecting message
        if (isMobileDevice()) {
          setIsRedirecting(true)
          setIsLoading(false)

          // After 10 seconds, if still no redirect, show error
          mobileRedirectTimeoutRef.current = schedule(() => {
            if (hasRedirectedRef.current || errorRef.current) return

            // Same last-chance check as the desktop branch: a callback already
            // fired, or the widget was inserted into this page — possibly after
            // the 2s early-detection window closed. It is open, not blocked.
            if (widgetOpenedRef.current || widgetEverDetectedRef.current || checkWidgetOpened()) {
              widgetOpenedRef.current = true
              return
            }

            setIsRedirecting(false)
            setError(optionsRef.current.errorMessages.popupBlocked)
            // Widget never opened (popup likely blocked)
            const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : 'Unknown'
            markAsFailed(
              `Mobile: Redirect timeout after 10s - popup likely blocked (UA: ${userAgent.substring(0, 50)})`
            )
          }, 10000)
        } else {
          setIsLoading(false)
        }
      } catch (err) {
        clientLogger.error(logCategory, 'Widget initialization error', {
          error: err instanceof Error ? err.message : String(err),
        })
        setError(optionsRef.current.errorMessages.initializationFailedFallback)
        setIsLoading(false)
        setIsRedirecting(false)
        // Mark as failed - widget initialization threw an error
        markAsFailed(
          `Widget initialization error: ${err instanceof Error ? err.message : 'Unknown error'}`
        )
      }
    }

    loadWayForPayScript()

    // Cleanup
    return () => {
      disposed = true
      window.removeEventListener('error', handleWindowError, true)
      // The <script> tag itself stays (it may still be loading and a later run can
      // reuse it); only this run's load/error handlers are detached.
      detachScriptListeners?.()
      pendingTimeouts.forEach(clearTimeout)
      pendingTimeouts.clear()
      scriptLoadTimeoutRef.current = null
      widgetOpenCheckTimeoutRef.current = null
      if (mobileRedirectTimeoutRef.current) {
        clearTimeout(mobileRedirectTimeoutRef.current)
        mobileRedirectTimeoutRef.current = null
      }
      stopEarlyDetection()
    }
  }, [options.paymentParams])

  return { isLoading, error, isRedirecting }
}
