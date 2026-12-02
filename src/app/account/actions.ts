'use server';
import { revalidatePath } from 'next/cache';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';

/** Save a US mobile number and the text-alert choice. */
export async function saveTexts(form: FormData) {
  const session = await auth();
  if (!session?.user) return;
  const digits = String(form.get('phone') ?? '').replace(/\D/g, '');
  const phone = digits.length === 10 ? `+1${digits}` : digits.length === 11 && digits.startsWith('1') ? `+${digits}` : null;
  const on = form.get('smsAlerts') === 'on' && form.get('consent') === 'on' && !!phone;
  await prisma.user.update({ where: { id: session.user.id }, data: { phone, smsAlerts: on } });
  revalidatePath('/account');
}
