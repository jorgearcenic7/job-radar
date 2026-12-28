import { IntentLink } from "@/components/intent-link";
import { companyHref } from "@/features/company/name";

export function CompanyLink({ name }: { name: string }) {
  return (
    <IntentLink href={companyHref(name)} className="underline decoration-slate-300 underline-offset-4 hover:decoration-current">
      {name}
    </IntentLink>
  );
}
