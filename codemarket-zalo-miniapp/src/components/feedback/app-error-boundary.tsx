import React from "react";
import { ErrorState } from "./error-state";

interface State {
  hasError: boolean;
  retryKey: number;
}

export class AppErrorBoundary extends React.Component<
  React.PropsWithChildren,
  State
> {
  state: State = { hasError: false, retryKey: 0 };

  static getDerivedStateFromError(): Partial<State> {
    return { hasError: true };
  }

  handleRetry = (): void => {
    this.setState((state) => ({
      hasError: false,
      retryKey: state.retryKey + 1,
    }));
  };

  render() {
    if (this.state.hasError)
      return (
        <ErrorState
          title="Ứng dụng chưa thể tiếp tục"
          message="Ứng dụng gặp sự cố. Vui lòng thử lại."
          onRetry={this.handleRetry}
        />
      );
    return (
      <React.Fragment key={this.state.retryKey}>
        {this.props.children}
      </React.Fragment>
    );
  }
}
