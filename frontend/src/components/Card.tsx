import { cn } from '../utils'

interface CardProps {
  children: React.ReactNode
  className?: string
  hover?: boolean
  onClick?: () => void
}

export function Card({ children, className, hover, onClick }: CardProps) {
  const Component = onClick ? 'button' : 'div'

  return (
    <Component
      onClick={onClick}
      className={cn(
        'bg-white rounded-2xl border border-neutral-200/60 p-4 text-left w-full shadow-sm',
        hover && 'hover:border-neutral-300 hover:shadow-md transition-all duration-200',
        className,
      )}
    >
      {children}
    </Component>
  )
}
