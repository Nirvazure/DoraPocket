import type { Metadata } from 'next'
import { ProfileLibrary } from './_components/profile-library'
import { AppNav } from '@/components/common/app-nav'
import { PageShell } from '@/components/common/page-shell'
import { UnifiedTopBar } from '@/components/common/unified-top-bar'
import { APP_BRAND_TITLE } from '@/shared/copy/ui-copy'

export const metadata: Metadata = {
  title: '我的口袋 · 个人中心 | DoraPocket',
  description: '管理收藏和文件夹，将自己的工具公开到抽屉。',
}

export default function ProfileRoutePage() {
  return (
    <PageShell
      header={
        <UnifiedTopBar
          title={APP_BRAND_TITLE}
          subtitle="个人中心 · 管理我的收藏"
          rightSlot={<AppNav current="profile" />}
        />
      }
    >
      <main className="min-w-0">
        <ProfileLibrary />
      </main>
    </PageShell>
  )
}
