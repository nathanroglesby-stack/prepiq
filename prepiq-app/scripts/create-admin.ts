/* Usage: npm run admin:create -- you@example.com "Your Name" 'a-strong-password' */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const [email, name, password] = process.argv.slice(2);
if (!email || !password || password.length < 10) {
  console.error('Usage: npm run admin:create -- email "Name" password(10+ chars)');
  process.exit(1);
}
const prisma = new PrismaClient();
const passwordHash = await bcrypt.hash(password, 12);
await prisma.user.upsert({
  where: { email: email.toLowerCase() },
  update: { role: 'ADMIN', passwordHash, name },
  create: { email: email.toLowerCase(), name, passwordHash, role: 'ADMIN' },
});
console.log(`Admin ready: ${email}`);
await prisma.$disconnect();
