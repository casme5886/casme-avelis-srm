import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * ✅ SENIOR REVIEW FIX: PostgREST `.or()` filter satrlariga xom
 * foydalanuvchi kiritmasini qo'yishdan oldin ishlatiladi.
 *
 * MUAMMO: `.or(\`full_name.ilike.%${searchTerm}%\`)` kabi qurilmalarda
 * agar `searchTerm` tarkibida `,`, `(`, `)` yoki `.` belgilari bo'lsa,
 * bu PostgREST filter SINTAKSISINING bir qismi sifatida talqin qilinib,
 * qidiruv mantig'ini o'zgartirishi mumkin (masalan qo'shimcha shart
 * qo'shish yoki boshqa ustunni nishonga olish). Bu TO'LIQ SQL
 * in'ektsiya EMAS (RLS baribir ishlaydi, xom SQL bajarilmaydi), lekin
 * filter-darajasidagi in'ektsiya — kutilmagan/nomaqbul natijalarga olib
 * kelishi mumkin.
 *
 * YECHIM: PostgREST filter sintaksisida maxsus ma'noga ega bo'lgan
 * belgilarni (`,`, `(`, `)`, `.`, `*`) olib tashlaydi — oddiy matn
 * qidiruvi uchun bular umuman kerak emas.
 */
export function sanitizeSearchTerm(input: string): string {
  return input.replace(/[,().*]/g, '').trim();
}
