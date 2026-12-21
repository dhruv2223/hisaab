import Alert from './ui/Alert.jsx';
import Button from './ui/Button.jsx';

/**
 * Shows a query's loading and error states, and renders `children(data)` once
 * the data is there. A failed load offers a retry.
 */
export default function QueryState({ query, loading = 'Loading…', errorTitle = "Couldn't load this", children }) {
  if (query.isPending) {
    return (
      <p role="status" className="py-6 text-center text-sm text-slate-500">
        {loading}
      </p>
    );
  }
  if (query.isError) {
    return (
      <div className="space-y-3">
        <Alert title={errorTitle}>{query.error.message}</Alert>
        <Button variant="secondary" onClick={() => query.refetch()} loading={query.isFetching}>
          Try again
        </Button>
      </div>
    );
  }
  return children(query.data);
}
