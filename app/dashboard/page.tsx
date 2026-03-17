import { auth, currentUser } from '@clerk/nextjs/server'

export default async function DashboardPage() {
  const { userId } = await auth()
  const user = await currentUser()

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold">Dashboard</h1>
      <p className="mt-2 text-gray-600">Welcome, {user?.firstName}!</p>
      <p className="mt-1 text-sm text-gray-400">Your Clerk userId: {userId}</p>
    </div>
  )
}