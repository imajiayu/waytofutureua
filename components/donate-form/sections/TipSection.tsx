'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { ChevronDownIcon } from '@/components/icons'

import type { FieldErrors, FieldKey } from './types'
import { clampAmount } from './utils'

interface Props {
  locale: string
  tipAmount: number
  tipAmountInput: string
  setTipAmount: (val: number) => void
  setTipAmountInput: (val: string) => void
  tipAmountRef: React.RefObject<HTMLInputElement | null>
  fieldErrors: FieldErrors
  clearFieldError: (key: FieldKey) => void
}

const TIP_OPTIONS = [0, 5, 10, 20]

export default function TipSection({
  locale,
  tipAmount,
  tipAmountInput,
  setTipAmount,
  setTipAmountInput,
  tipAmountRef,
  fieldErrors,
  clearFieldError,
}: Props) {
  const t = useTranslations('donate')
  // 默认收起。校验失败时 DonationFormCard 会在下一帧聚焦输入框，这里在渲染阶段直接展开，
  // 保证输入框在同一次提交里已挂载；之后用户改值清掉错误也不会再收起
  const [isOpen, setIsOpen] = useState(false)
  if (fieldErrors.tipAmount && !isOpen) setIsOpen(true)

  return (
    <div className="border-t pt-4">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-medium">
          <span id="tip-title">{t('tip.title')}</span>
          {/* 「可选」标签本身就是展开/收起按钮 */}
          <button
            type="button"
            onClick={() => setIsOpen((v) => !v)}
            aria-expanded={isOpen}
            aria-controls="tip-panel"
            aria-labelledby="tip-title tip-optional"
            className="ml-2 inline-flex items-center gap-0.5 rounded-full bg-ukraine-blue-500 py-1 pl-2.5 pr-2 align-[1px] text-xs font-medium leading-4 text-white transition-colors hover:bg-ukraine-blue-600"
          >
            <span id="tip-optional" className="badge-text">
              {t('tip.optional')}
            </span>
            <ChevronDownIcon
              className={`h-3.5 w-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
        {!isOpen && tipAmount > 0 && (
          <span className="flex-shrink-0 font-data text-sm font-semibold text-ukraine-blue-600">
            +${tipAmount.toFixed(2)}
          </span>
        )}
      </div>

      {isOpen && (
        <div id="tip-panel">
          <p className="mb-3 mt-1 text-xs leading-relaxed text-gray-600">
            {t('tip.summary')}{' '}
            <a
              href={`/${locale}/donate/0`}
              className="whitespace-nowrap font-medium text-ukraine-blue-500 hover:text-ukraine-blue-600 hover:underline"
            >
              {t('tip.viewDetails')} ›
            </a>
          </p>

          <div className="mb-2 grid grid-cols-4 gap-2">
            {TIP_OPTIONS.map((amount) => {
              // $0 = 不赞助，默认选中；输入框清空或填 0 时也回到它
              const selected =
                amount === 0
                  ? tipAmount === 0
                  : tipAmount === amount && tipAmountInput === String(amount)
              return (
                <button
                  key={amount}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    clearFieldError('tipAmount')
                    clearFieldError('total')
                    setTipAmount(amount)
                    setTipAmountInput(amount === 0 ? '' : String(amount))
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${
                    selected
                      ? 'border-ukraine-blue-500 bg-ukraine-blue-50 text-ukraine-blue-600'
                      : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  ${amount}
                </button>
              )
            })}
          </div>
          <input
            ref={tipAmountRef}
            id="tip-amount"
            aria-labelledby="tip-title"
            type="number"
            min="0"
            max="9999.9"
            step="0.1"
            value={tipAmountInput}
            onKeyDown={(e) => {
              if (e.key === 'e' || e.key === 'E' || e.key === '+' || e.key === '-') {
                e.preventDefault()
              }
            }}
            onChange={(e) => {
              clearFieldError('tipAmount')
              clearFieldError('total')
              const val = e.target.value
              setTipAmountInput(val)
              const num = parseFloat(val)
              setTipAmount(!isNaN(num) && num >= 0 ? num : 0)
            }}
            onBlur={() => {
              const { value } = clampAmount(tipAmountInput, 0, 9999.9, 0)
              setTipAmount(value)
              setTipAmountInput(value === 0 ? '' : String(value))
            }}
            aria-invalid={!!fieldErrors.tipAmount}
            aria-describedby={fieldErrors.tipAmount ? 'tip-amount-error' : undefined}
            className="w-full rounded-lg border border-gray-300 p-2 text-sm focus:border-transparent focus:ring-2 focus:ring-ukraine-blue-500"
            placeholder={t('tip.placeholder')}
          />
          {fieldErrors.tipAmount && (
            <p
              id="tip-amount-error"
              role="alert"
              className="mt-1 flex items-start gap-1 text-xs text-red-600"
            >
              <svg
                className="mt-0.5 h-3.5 w-3.5 flex-shrink-0"
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path
                  fillRule="evenodd"
                  d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                  clipRule="evenodd"
                />
              </svg>
              <span>{fieldErrors.tipAmount}</span>
            </p>
          )}
          {tipAmount > 0 && (
            <p className="mt-2 flex items-center gap-1 text-xs text-ukraine-gold-700">
              <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fillRule="evenodd"
                  d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z"
                  clipRule="evenodd"
                />
              </svg>
              {t('tip.thankYou')}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
