'use client'

import Link from 'next/link'
import { FolderHeart } from 'lucide-react'
import { useAuthSessionQuery } from '@/lib/query/auth-session'
import { Button, buttonVariants } from '@/components/ui/button'
import { PersonalLibrary } from './personal-library'

export function ProfileLibrary() {
  const { data, isPending, isError, refetch } = useAuthSessionQuery()
  if (isPending)
    return (
      <p role="status" className="py-16 text-center text-sm text-slate-600">
        正在读取个人中心…
      </p>
    )
  if (isError)
    return (
      <div role="alert" className="py-16 text-center">
        无法确认登录状态。
        <Button variant="link" onClick={() => void refetch()}>
          重试
        </Button>
      </div>
    )
  if (data?.authenticated && data.user)
    return <PersonalLibrary key={data.user.id} userId={data.user.id} />
  return (
    <section className="dp-page-surface mx-auto flex max-w-lg flex-col items-center gap-4 rounded-3xl p-10 text-center">
      <FolderHeart className="size-9 text-sky-700" aria-hidden />
      <h1 className="text-2xl font-bold">我的口袋</h1>
      <p className="text-sm text-slate-600">登录后即可管理收藏、私人资源和文件夹。</p>
      <Link className={buttonVariants()} href="/login?next=%2Fprofile">
        登录后查看
      </Link>
    </section>
  )
}
