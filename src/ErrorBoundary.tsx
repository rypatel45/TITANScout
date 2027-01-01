import { Component, type ReactNode } from 'react';

/** Shows what went wrong instead of a blank page. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return <div className="card space-y-3">
      <p>⚠ This screen failed to load. Your saved records have not been deleted.</p>
      <p className="text-sm text-muted break-words">{error.name}: {error.message}</p>
      <button className="btn" onClick={() => location.reload()}>Reload</button>
    </div>;
  }
}
