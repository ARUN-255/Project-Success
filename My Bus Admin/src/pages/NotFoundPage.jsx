import { Link } from 'react-router-dom'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'

export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-light-surface flex items-center justify-center p-6">
      <Card elevated className="max-w-md w-full text-center flex flex-col items-center gap-4 p-8">
        <div className="w-14 h-14 rounded-xl bg-light-primary-container border border-light-warm-border text-sunrise-orange flex items-center justify-center">
          <span className="material-symbols-outlined text-[30px]" aria-hidden="true">
            wrong_location
          </span>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="font-label text-label-md text-light-on-surface-muted tabular-nums">404</span>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Page not found</h1>
          <p className="font-body text-body-md text-light-on-surface-muted">
            The page you are looking for does not exist or has been moved.
          </p>
        </div>
        <Link to="/buses">
          <Button variant="primary" icon="directions_bus">
            Go to Buses
          </Button>
        </Link>
      </Card>
    </div>
  )
}
