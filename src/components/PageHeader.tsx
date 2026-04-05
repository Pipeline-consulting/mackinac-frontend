interface PageHeaderProps {
  title: string;
  subtitle?: string;
  center?: React.ReactNode;
  actions?: React.ReactNode;
}

export function PageHeader({ title, subtitle, center, actions }: PageHeaderProps) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        {subtitle && (
          <p className="text-muted-foreground">{subtitle}</p>
        )}
      </div>
      {center}
      {actions && <div className="flex items-center gap-3">{actions}</div>}
    </div>
  );
}
