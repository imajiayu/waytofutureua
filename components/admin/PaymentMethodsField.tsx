import {
  getSupportedPaymentMethods,
  PAYMENT_METHODS,
  type PaymentMethod,
} from '@/lib/payment-method'

const LABELS: Record<PaymentMethod, string> = {
  card: 'Bank card (WayForPay)',
  wechatAlipay: 'WeChat Pay / Alipay (EPay)',
  crypto: 'Cryptocurrency (NOWPayments)',
}

interface Props {
  value: string[] | null | undefined
  onChange: (value: PaymentMethod[]) => void
}

export default function PaymentMethodsField({ value, onChange }: Props) {
  const selected = getSupportedPaymentMethods(value)

  const toggle = (method: PaymentMethod) =>
    onChange(
      PAYMENT_METHODS.filter((m) => (m === method ? !selected.includes(m) : selected.includes(m)))
    )

  return (
    <fieldset className="border-b pb-4">
      <legend className="mb-3 font-body text-lg font-semibold">Payment Methods</legend>
      <div className="space-y-2">
        {PAYMENT_METHODS.map((method) => {
          const checked = selected.includes(method)
          return (
            <label key={method} className="flex items-center text-sm text-gray-700">
              <input
                type="checkbox"
                checked={checked}
                // The last enabled method cannot be turned off.
                disabled={checked && selected.length === 1}
                onChange={() => toggle(method)}
                className="mr-2"
              />
              {LABELS[method]}
            </label>
          )
        })}
      </div>
      <p className="mt-2 text-xs text-gray-500">
        Donors only see the selected methods. At least one is required.
      </p>
    </fieldset>
  )
}
