import crypto from "crypto";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function hashPassword(password) {
  if (!password) return null;
  return crypto.pbkdf2Sync(password, "ledgerly_salt_2026", 1000, 64, "sha512").toString("hex");
}

async function main() {
  const phone = process.argv[2];
  const newPassword = process.argv[3];

  if (!phone || !newPassword) {
    console.log("\n❌ Usage: node reset-password.js <phone_number> <new_password>\n");
    console.log("Example: node reset-password.js 9876543210 MyNewPassword123\n");
    process.exit(1);
  }

  try {
    const hashedPassword = hashPassword(newPassword);

    const user = await prisma.user.update({
      where: { phone: String(phone) },
      data: { password: hashedPassword },
    });

    console.log(`\n✅ Password successfully updated & hashed for mobile: ${user.phone}`);
  } catch (error) {
    if (error.code === "P2025") {
      console.log(`\n⚠️  User with phone number "${phone}" was not found in database.`);
    } else {
      console.error("\n❌ Error resetting password:", error.message);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main();
