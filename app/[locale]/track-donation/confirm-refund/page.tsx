import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

import { getRefundConfirmation } from '@/app/actions/track-donation'

import ConfirmRefundPanel from './confirm-refund-panel'

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await props.params
  const t = await getTranslations({ locale, namespace: 'trackDonation.confirmRefund' })
  return {
    title: t('pageTitle'),
    robots: { index: false, follow: false },
  }
}

/**
 * Landing page of the refund-confirmation email.
 *
 * Opening the link only shows what would be refunded — mail scanners prefetch
 * links, so the refund itself waits for an explicit button press (confirmRefund).
 */
export default async function ConfirmRefundPage(props: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ token?: string | string[] }>
}) {
  const { locale } = await props.params
  const { token } = await props.searchParams
  const tokenValue = typeof token === 'string' ? token : ''

  const result = tokenValue
    ? await getRefundConfirmation(tokenValue)
    : { error: 'invalidRefundLink' as const }

  return (
    <div className="min-h-screen bg-slate-50 px-6 py-16">
      <div className="mx-auto max-w-xl">
        <ConfirmRefundPanel
          token={tokenValue}
          locale={locale}
          summary={'summary' in result ? result.summary : null}
          loadError={'error' in result ? result.error : null}
        />
      </div>
    </div>
  )
}
