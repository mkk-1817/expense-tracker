import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "./lib/auth.js";

const prisma = new PrismaClient();

async function main() {
  const phone = process.argv[2];
  const newPassword = process.argv[3];

  if (!phone || !newPassword || String(newPassword).length < 4) {
    console.log("\n❌ Usage: node reset-password.js <phone_number> <new_password (min 4 chars)>\n");
    console.log("Example: node reset-password.js 9876543210 MyNewPassword123\n");
    process.exit(1);
  }

  try {
    const hashedPassword = hashPassword(newPassword);

    const user = await prisma.user.update({
      where: { phone: String(phone).trim() },
      data: { password: hashedPassword },
    });

    console.log(`\n✅ Password successfully updated & hashed (scrypt) for mobile: ${user.phone}`);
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
