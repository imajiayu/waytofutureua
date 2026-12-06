'use client'

import { useTranslations } from 'next-intl'

import { MapPinIcon } from '@/components/icons'

interface Props {
  projectName: string
  location: string
  unitName: string
  unitPrice: number
  isAggregatedProject: boolean
  /** 贴在头部右侧、撑满整栏高度的操作按钮，如桌面端侧栏的「查看捐赠记录」 */
  action?: React.ReactNode
}

export default function ProjectSummaryHeader({
  projectName,
  location,
  unitName,
  unitPrice,
  isAggregatedProject,
  action,
}: Props) {
  const t = useTranslations('donate')

  return (
    <div className="flex border-b border-gray-200 bg-ukraine-blue-50">
      <div className="min-w-0 flex-1 px-5 py-4">
        <h3 className="line-clamp-2 font-display text-base font-bold text-gray-900">
          {projectName}
        </h3>
        {/* 地点和单价并成一行 */}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-600">
          <span className="flex items-center gap-1.5">
            <MapPinIcon className="h-4 w-4 flex-shrink-0" />
            {location}
          </span>
          {!isAggregatedProject && (
            <span className="whitespace-nowrap">
              <span className="font-data font-bold text-ukraine-blue-500">
                ${unitPrice.toFixed(2)}
              </span>{' '}
              <span className="text-gray-500">{t('quantity.perUnit', { unitName })}</span>
            </span>
          )}
        </div>
      </div>
      {action && <div className="flex flex-shrink-0">{action}</div>}
    </div>
  )
}
