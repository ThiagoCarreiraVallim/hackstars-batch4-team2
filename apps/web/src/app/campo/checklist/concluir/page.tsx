import { redirect } from 'next/navigation';

// O fluxo novo do checklist é uma página só com passos (/campo/checklist).
export default function ConcluirPage() {
  redirect('/campo/checklist');
}
