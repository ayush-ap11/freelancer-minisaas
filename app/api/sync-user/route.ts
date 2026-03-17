import { auth, currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";

export async function POST() {
  const { userId } = await auth();
  const user = await currentUser();

  if (!userId || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Check if user already exists
  const existing = await prisma.user.findUnique({ where: { id: userId } });
  if (existing) {
    return NextResponse.json({
      message: "User already exists",
      user: existing,
    });
  }

  const primaryEmail = user.emailAddresses[0]?.emailAddress;

  // Create Stripe customer
  const stripeCustomer = await stripe.customers.create({
    email: primaryEmail,
    name: `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim(),
    metadata: { clerkUserId: userId },
  });

  // Create user in MongoDB
  const newUser = await prisma.user.create({
    data: {
      id: userId,
      email: primaryEmail!,
      firstName: user.firstName ?? "",
      lastName: user.lastName ?? "",
      stripeCustomerId: stripeCustomer.id,
      subscriptionPlan: "FREE",
    },
  });

  return NextResponse.json({ message: "User synced!", user: newUser });
}
