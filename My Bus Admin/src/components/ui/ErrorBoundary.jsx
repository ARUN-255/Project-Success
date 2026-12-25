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
            className="w-full h-[360px] rounded-xl border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center p-6 text-center gap-2"
          >
            <p className="font-semibold text-slate-800">Map failed to load. Try refreshing.</p>
          </div>
        )
      )
    }
    return this.props.children
  }
}
