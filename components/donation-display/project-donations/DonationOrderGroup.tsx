'use client'

import { useTranslations } from 'next-intl'

import { canViewResult, type DonationStatus } from '@/lib/donation-status'
import { formatDate } from '@/lib/i18n-utils'
import type { AppLocale } from '@/types'

import DonationStatusBadge from '../DonationStatusBadge'
import type { ProjectDonation } from './types'

// Mixed-status orders list the furthest-along units first.
const STATUS_DISPLAY_ORDER: DonationStatus[] = ['completed', 'delivering', 'confirmed', 'paid']

const statusRank = (status: DonationStatus) => {
  const index = STATUS_DISPLAY_ORDER.indexOf(status)
  return index === -1 ? STATUS_DISPLAY_ORDER.length : index
}

function splitByStatus(group: ProjectDonation[]): [DonationStatus, ProjectDonation[]][] {
  const byStatus = new Map<DonationStatus, ProjectDonation[]>()
  for (const donation of group) {
    const units = byStatus.get(donation.donation_status)
    if (units) units.push(donation)
    else byStatus.set(donation.donation_status, [donation])
  }
  return [...byStatus.entries()].sort(([a], [b]) => statusRank(a) - statusRank(b))
}

interface Props {
  /** All rows of one payment order; only donation ID and status differ between them. */
  group: ProjectDonation[]
  locale: AppLocale
  onViewResult: (donationPublicId: string) => void
}

export default function DonationOrderGroup({ group, locale, onViewResult }: Props) {
  const t = useTranslations('projectDonationList')
  const first = group[0]
  const unitCount = group.length
  const total = group.reduce((sum, donation) => sum + donation.amount, 0)
  const statusLines = splitByStatus(group)
  const hasViewableResult = group.some((donation) => canViewResult(donation.donation_status))
  const date = formatDate(first.donated_at, locale)
  const unitsLabel = unitCount > 1 ? t('units', { count: unitCount }) : null

  const renderChips = (units: ProjectDonation[]) => (
    <div className="flex min-w-0 flex-wrap gap-1.5">
      {units.map((donation) =>
        canViewResult(donation.donation_status) ? (
          <button
            key={donation.id}
            type="button"
            aria-label={t('viewResultFor', { id: donation.donation_public_id })}
            onClick={() => onViewResult(donation.donation_public_id)}
            className="rounded-md bg-ukraine-blue-50 px-2 py-0.5 font-data text-[13px] text-ukraine-blue-700 transition-colors hover:bg-ukraine-blue-500 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ukraine-blue-500"
          >
            {donation.donation_public_id}
          </button>
        ) : (
          <span
            key={donation.id}
            className="rounded-md bg-gray-100 px-2 py-0.5 font-data text-[13px] text-gray-700"
          >
            {donation.donation_public_id}
          </span>
        )
      )}
    </div>
  )

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1.5 border-t border-gray-100 py-4 first:border-t-0 first:pt-0 last:pb-0 md:grid-cols-[190px_minmax(0,1fr)_120px] md:gap-x-6">
      {/* Donor — mobile: row 1 left; desktop: column 1 with the date */}
      <div className="min-w-0">
        <div className="truncate font-data text-sm text-gray-600">
          {first.donor_email_obfuscated || 'N/A'}
        </div>
        <div className="mt-0.5 hidden text-xs text-gray-500 md:block">{date}</div>
      </div>

      {/* Total — mobile: row 1 right; desktop: column 3 */}
      <div className="text-right md:order-last">
        <div className="whitespace-nowrap font-data text-base font-bold text-gray-900">
          {first.currency} {total.toFixed(2)}
        </div>
        {unitCount > 1 && (
          <div className="hidden font-data text-xs text-gray-500 md:block">
            {t('unitBreakdown', { count: unitCount, amount: first.amount.toFixed(2) })}
          </div>
        )}
      </div>

      {/* Units — mobile: row 2 full width; desktop: column 2 */}
      <div className="col-span-2 min-w-0 md:col-span-1">
        <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-500">
          {statusLines.length === 1 && <DonationStatusBadge status={first.donation_status} />}
          <span className="md:hidden">{[unitsLabel, date].filter(Boolean).join(' · ')}</span>
          {unitsLabel && <span className="hidden md:inline">{unitsLabel}</span>}
          {hasViewableResult && (
            <span className="ml-auto text-xs text-ukraine-blue-500">{t('clickToViewResult')}</span>
          )}
        </div>

        {statusLines.length === 1 ? (
          renderChips(group)
        ) : (
          <div className="space-y-1.5">
            {statusLines.map(([status, units]) => (
              <div key={status} className="flex items-start gap-2">
                <span className="shrink-0 pt-0.5">
                  <DonationStatusBadge status={status} />
                </span>
                {renderChips(units)}
              </div>
            ))}
          </div>
        )}
      </div>
    </li>
  )
}
