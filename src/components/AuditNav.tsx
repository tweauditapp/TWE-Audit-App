import { Link } from 'react-router-dom';

const LINKS = [
  { to: '', label: 'Site visit' },
  { to: '/documentation', label: 'Documentation Audit' },
  { to: '/qr', label: 'Quality Review' },
  { to: '/review', label: 'Review' },
];

export function AuditNav({ auditId, current }: { auditId: string; current: string }) {
  return (
    <nav className="mb-4 flex flex-wrap gap-2">
      {LINKS.map((link) => {
        const href = `/audits/${auditId}${link.to}`;
        const active = current === link.to;
        return (
          <Link
            key={link.label}
            to={href}
            className={`inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold ${
              active ? 'bg-navy text-white' : 'border border-line bg-white'
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
