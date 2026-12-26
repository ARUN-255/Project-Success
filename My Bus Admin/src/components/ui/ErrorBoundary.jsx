import { Component } from 'react'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, info) {
    console.error('ErrorBoundary caught an error:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback ?? (
          <div
            role="alert"
            className="w-full h-[360px] rounded-xl border border-dashed border-light-outline-variant bg-light-surface-card flex flex-col items-center justify-center p-6 text-center gap-2"
          >
            <p className="font-headline text-headline-sm text-light-on-surface">Map failed to load. Try refreshing.</p>
          </div>
        )
      )
    }
    return this.props.children
  }
}
