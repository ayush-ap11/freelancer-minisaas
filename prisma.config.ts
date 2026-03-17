import "dotenv/config"
import { defineConfig } from "prisma/config"
import dotenv from "dotenv"

// Explicitly load .env.local
dotenv.config({ path: ".env.local" })

export default defineConfig({
  schema: "prisma/schema.prisma",
  engine: "classic",
  datasource: {
    url: process.env.DATABASE_URL!,
  },
})