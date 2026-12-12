import Link from "next/link";
import styles from "./ClientAdminNavigation.module.css";

type AdminPage = "reviews" | "clients" | "next-week";

const links: { id: AdminPage; href: string; label: string }[] = [
  { id: "reviews", href: "/reviews/admin", label: "Отзывы" },
  { id: "clients", href: "/clients/admin", label: "Общая база клиентов" },
  { id: "next-week", href: "/clients/admin/next-week", label: "Клиенты следующей недели" },
];

export function ClientAdminNavigation({ active }: { active: AdminPage }) {
  return (
    <nav className={styles.navigation} aria-label="Разделы администрирования">
      {links.map((link) => (
        <Link
          aria-current={active === link.id ? "page" : undefined}
          className={`${styles.link} ${active === link.id ? styles.active : ""}`}
          href={link.href}
          key={link.id}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
