import { redirect } from 'next/navigation';
// import Link from 'next/link';

// const MODULOS = [
//   {
//     href: '/conta',
//     titulo: 'Minha conta',
//     texto: 'Entre e veja seus perfis e permissões.',
//   },
//   {
//     href: '/campo',
//     titulo: 'Campo (PWA)',
//     texto: 'Checklist semanal e chamados pelo celular. Em construção (F03, F08).',
//   },
// ];

export default function HomePage() {
  redirect('/painel');
}
