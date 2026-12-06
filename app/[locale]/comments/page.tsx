import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

import PageViewTracker from '@/components/analytics/PageViewTracker'
import DonorCommentForm from '@/components/donor-comments/DonorCommentForm'
import DonorCommentList from '@/components/donor-comments/DonorCommentList'
import { locales } from '@/i18n/config'
import { BASE_URL, getAlternates } from '@/lib/constants'
import { DONOR_COMMENTS_PAGE_SIZE } from '@/lib/donor-comments'
import { logger } from '@/lib/logger'
import { type DonorCommentsPage, getDonorCommentsPage } from '@/lib/supabase/queries'
import { isAppLocale } from '@/types'

export const revalidate = 120

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }))
}

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await props.params

  const t = await getTranslations({ locale, namespace: 'donorComments' })
  const tMeta = await getTranslations({ locale, namespace: 'metadata' })

  const title = t('pageTitle')
  const description = tMeta('commentsDescription')

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `${BASE_URL}/${locale}/comments`,
    },
    twitter: { title, description },
    alternates: getAlternates(`/${locale}/comments`),
  }
}

export default async function DonorCommentsPage(props: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await props.params
  const locale = isAppLocale(rawLocale) ? rawLocale : 'en'
  const t = await getTranslations({ locale, namespace: 'donorComments' })

  let firstPage: DonorCommentsPage
  try {
    firstPage = await getDonorCommentsPage(null, DONOR_COMMENTS_PAGE_SIZE)
  } catch (err) {
    // 读取失败时页面仍可用（表单照常提交），下次 revalidate 再取
    logger.error('COMMENT', 'Failed to load donor comments', {
      error: err instanceof Error ? err.message : String(err),
    })
    firstPage = { comments: [], nextCursor: null }
  }

  return (
    <div className="bg-white">
      <PageViewTracker pageType="other" locale={locale} />

      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 md:py-16">
        <h1 className="font-display text-3xl font-bold text-gray-900 sm:text-4xl">{t('title')}</h1>
        <p className="mt-3 leading-relaxed text-gray-600">{t('description')}</p>

        <section className="mt-10 border-y border-gray-200 py-8">
          <DonorCommentForm />
        </section>

        <section className="mt-4">
          <DonorCommentList
            key={firstPage.comments[0]?.id ?? 0}
            initialPage={firstPage}
            locale={locale}
          />
        </section>
      </div>
    </div>
  )
}
