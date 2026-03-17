import { headers } from 'next/headers'
import { WebhookEvent } from '@clerk/nextjs/server'
import { Webhook } from 'svix'
import { prisma } from '@/lib/prisma'
import { stripe } from '@/lib/stripe'

export async function POST(req: Request) {
  const WEBHOOK_SECRET = process.env.CLERK_WEBHOOK_SECRET

  if (!WEBHOOK_SECRET) {
    throw new Error('CLERK_WEBHOOK_SECRET is missing from .env.local')
  }

  const headerPayload = await headers()
  const svix_id = headerPayload.get('svix-id')
  const svix_timestamp = headerPayload.get('svix-timestamp')
  const svix_signature = headerPayload.get('svix-signature')

  if (!svix_id || !svix_timestamp || !svix_signature) {
    return new Response('Missing svix headers', { status: 400 })
  }

  const payload = await req.json()
  const body = JSON.stringify(payload)

  const wh = new Webhook(WEBHOOK_SECRET)
  let evt: WebhookEvent

  try {
    evt = wh.verify(body, {
      'svix-id': svix_id,
      'svix-timestamp': svix_timestamp,
      'svix-signature': svix_signature,
    }) as WebhookEvent
  } catch (err) {
    console.error('Webhook verification failed:', err)
    return new Response('Invalid webhook signature', { status: 400 })
  }

  const eventType = evt.type

  // ✅ New user signed up
  if (eventType === 'user.created') {
    const { id, email_addresses, first_name, last_name } = evt.data
    const primaryEmail = email_addresses[0]?.email_address

    if (!primaryEmail) {
      return new Response('No email found', { status: 400 })
    }

    // Create a Stripe customer for this user
    const stripeCustomer = await stripe.customers.create({
      email: primaryEmail,
      name: `${first_name ?? ''} ${last_name ?? ''}`.trim(),
      metadata: {
        clerkUserId: id,
      },
    })

    // Save user to MongoDB with stripeCustomerId
    await prisma.user.create({
      data: {
        id: id,
        email: primaryEmail,
        firstName: first_name ?? '',
        lastName: last_name ?? '',
        stripeCustomerId: stripeCustomer.id,
        subscriptionPlan: 'FREE',
      },
    })

    console.log(`✅ New user created in MongoDB with Stripe customer: ${id}`)
  }

  // ✅ User updated
  if (eventType === 'user.updated') {
    const { id, email_addresses, first_name, last_name } = evt.data
    const primaryEmail = email_addresses[0]?.email_address

    await prisma.user.update({
      where: { id },
      data: {
        email: primaryEmail,
        firstName: first_name ?? '',
        lastName: last_name ?? '',
      },
    })

    console.log(`✅ User updated in MongoDB: ${id}`)
  }

  // ✅ User deleted
  if (eventType === 'user.deleted') {
    const { id } = evt.data

    // Get user to find their stripeCustomerId
    const user = await prisma.user.findUnique({ where: { id } })

    // Delete Stripe customer too
    if (user?.stripeCustomerId) {
      await stripe.customers.del(user.stripeCustomerId)
    }

    await prisma.user.delete({ where: { id } })

    console.log(`✅ User deleted from MongoDB: ${id}`)
  }

  return new Response('Webhook received', { status: 200 })
}