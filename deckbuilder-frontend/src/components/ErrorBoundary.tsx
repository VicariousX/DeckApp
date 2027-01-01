import { Component, type ErrorInfo, type ReactNode } from "react";
import { Link } from "react-router-dom";
import styles from "../pages/NotFoundPage.module.css";

type Props = {
  children: ReactNode;
  /** The address being shown. Going somewhere else clears the error. */
  place?: string;
  /** Around the whole app, where there is no router for links to use. */
  outermost?: boolean;
};

type State = { failed: boolean; place?: string };

/**
 * Shows a way back when a page crashes. Without one, React removes the whole app.
 * Plain buttons, so that it still works when the theme or the shared Button is what broke.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false, place: this.props.place };

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.place === state.place ? null : { failed: false, place: props.place };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[page crashed]", error, info.componentStack);
  }

  retry = () => this.setState({ failed: false });

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className={styles.page} role="alert">
        <h1>Something went wrong</h1>
        <p>This page stopped working. Try again, and if that doesn't help, reload.</p>
        <div className={styles.actions}>
          <button type="button" className="btn-main" onClick={this.retry}>Try again</button>
          <button type="button" className="btn-action" onClick={() => window.location.reload()}>Reload</button>
          {this.props.outermost ? (
            <a className="btn-action" href="/">Home</a>
          ) : (
            <Link className="btn-action" to="/">Home</Link>
          )}
        </div>
      </section>
    );
  }
}
