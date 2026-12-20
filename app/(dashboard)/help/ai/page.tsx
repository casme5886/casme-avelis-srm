import { redirect } from 'next/navigation';

// AI yordamchi endi «Merko bilan chat»ning o'zida: savolga AI darhol javob beradi, kerak bo'lsa operator qo'shiladi.
export default function AiHelpPage() {
  redirect('/help/support');
}
