'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'

import {
  type DonationStatus,
  getStatusGroup,
  isRefundPending,
  isRefundStatus,
  type StatusGroup,
} from '@/lib/donation-status'
import { clientLogger } from '@/lib/logger-client'
import type { I18nText } from '@/types'

import DonationIdsList from './DonationIdsList'
import EmptyState from './EmptyState'
import InfoCard from './InfoCard'
import LoadingState from './LoadingState'
import PageHeader from './PageHeader'
import StatusBanner from './StatusBanner'

type Donation = {
  id: number
  donation_public_id: string
  amount: number
  donor_email: string
  donation_status: DonationStatus
  projects: {
    id: number
    project_name_i18n: I18nText | null
    location_i18n: I18nText | null
    unit_name_i18n: I18nText | null
    aggregate_donations: boolean | null
  }
}

type Props = {
  orderReference: string
  locale: string
}

type OrderDisplayGroup = StatusGroup | 'refunding' | 'refunded'

/**
 * One order is one payment, but its rows can drift apart (a refund only touches the
 * refundable units, completed ones stay completed), so decide from every row:
 *   1. any refund row → refund state; "payment successful, email sent" would be wrong
 *   2. any paid row → success
 *   3. otherwise still in flight → processing. `widget_load_failed` counts here: the
 *      donor only reaches this page via the provider's return URL, and the payment
 *      webhook still upgrades widget_load_failed → paid.
 *   4. otherwise → failed
 */
function getOrderDisplayGroup(statuses: DonationStatus[]): OrderDisplayGroup {
  if (statuses.some(isRefundStatus)) {
    return statuses.some(isRefundPending) ? 'refunding' : 'refunded'
  }
  const groups = statuses.map(getStatusGroup)
  if (groups.includes('success')) return 'success'
  if (groups.includes('processing') || statuses.includes('widget_load_failed')) {
    return 'processing'
  }
  return 'failed'
}

export default function DonationDetails({ orderReference, locale }: Props) {
  const t = useTranslations('donateSuccess')
  const [donations, setDonations] = useState<Donation[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let isMounted = true

    const fetchDonations = async () => {
      try {
        const response = await fetch(`/api/donations/order/${encodeURIComponent(orderReference)}`)

        if (response.ok && isMounted) {
          const data = await response.json()

          if (data.donations && data.donations.length > 0) {
            setDonations(data.donations)
          }
        }
      } catch (error) {
        clientLogger.error('API', 'Error fetching order donations', {
          orderReference,
          error: error instanceof Error ? error.message : String(error),
        })
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    fetchDonations()

    return () => {
      isMounted = false
    }
  }, [orderReference])

  if (loading) {
    return <LoadingState title={t('title')} subtitle={t('thankYou')} message={t('loading')} />
  }

  if (donations.length === 0) {
    return (
      <EmptyState
        title={t('title')}
        subtitle={t('thankYou')}
        message={t('processing')}
        description={t('processingDescription')}
      />
    )
  }

  const statusGroup = getOrderDisplayGroup(donations.map((d) => d.donation_status))
  const totalAmount = donations.reduce((sum, d) => sum + Number(d.amount), 0)
  const donorEmail = donations[0].donor_email

  // Status-specific rendering
  if (statusGroup === 'refunding' || statusGroup === 'refunded') {
    return (
      <>
        <PageHeader
          title={t(`status.${statusGroup}.pageTitle`)}
          subtitle={t(`status.${statusGroup}.pageSubtitle`)}
        />

        <div className="space-y-4">
          <StatusBanner
            type="refund"
            title={t(`status.${statusGroup}.title`)}
            description={t(`status.${statusGroup}.description`)}
            amount={totalAmount}
            amountLabel={t('status.refund.amount')}
          />

          <DonationIdsList donations={donations} locale={locale} t={t} />

          <InfoCard
            variant="blue"
            title={t('status.refund.trackTitle')}
            description={t('status.refund.trackInfo')}
          />
        </div>
      </>
    )
  }

  if (statusGroup === 'failed') {
    return (
      <>
        <PageHeader
          title={t('status.failed.pageTitle')}
          subtitle={t('status.failed.pageSubtitle')}
          titleColor="text-red-600"
        />

        <div className="space-y-4">
          <StatusBanner
            type="failed"
            title={t('status.failed.title')}
            description={t('status.failed.description')}
            amount={totalAmount}
            amountLabel={t('status.failed.amount')}
          />

          <DonationIdsList donations={donations} locale={locale} t={t} />

          <InfoCard
            variant="blue"
            title={t('status.failed.helpTitle')}
            description={t('status.failed.helpText')}
          />
        </div>
      </>
    )
  }

  if (statusGroup === 'processing') {
    const emailIcon = (
      <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20">
        <path d="M2.003 5.884L10 9.882l7.997-3.998A2 2 0 0016 4H4a2 2 0 00-1.997 1.884z" />
        <path d="M18 8.118l-8 4-8-4V14a2 2 0 002 2h12a2 2 0 002-2V8.118z" />
      </svg>
    )

    return (
      <>
        <PageHeader
          title={t('status.processing.pageTitle')}
          subtitle={t('status.processing.pageSubtitle')}
        />

        <div className="space-y-4">
          <StatusBanner
            type="processing"
            title={t('status.processing.title')}
            description={t('status.processing.description')}
            amount={totalAmount}
            amountLabel={t('status.processing.amount')}
          />

          <InfoCard
            variant="blue"
            title={t('emailReminderTitle')}
            description={t('emailReminderDescription', { email: donorEmail })}
            icon={emailIcon}
          />

          <DonationIdsList donations={donations} locale={locale} t={t} />
        </div>
      </>
    )
  }

  // Success group
  const emailIcon = (
    <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20">
      <path d="M2.003 5.884L10 9.882l7.997-3.998A2 2 0 0016 4H4a2 2 0 00-1.997 1.884z" />
      <path d="M18 8.118l-8 4-8-4V14a2 2 0 002 2h12a2 2 0 002-2V8.118z" />
    </svg>
  )

  return (
    <>
      <PageHeader
        title={t('status.success.pageTitle')}
        subtitle={t('status.success.pageSubtitle')}
        titleColor="text-green-600"
      />

      <div className="space-y-4">
        <StatusBanner
          type="success"
          title={t('status.success.title')}
          description={t('status.success.description')}
          amount={totalAmount}
          amountLabel={t('status.success.amount')}
        />

        <InfoCard
          variant="blue"
          title={t('status.success.emailSent')}
          description={t('status.success.emailSentDescription', { email: donorEmail })}
          icon={emailIcon}
        />

        <DonationIdsList donations={donations} locale={locale} t={t} />

        <InfoCard
          variant="purple"
          title={t('status.success.nextSteps')}
          description={t('status.success.trackInfo')}
        />
      </div>
    </>
  )
}
