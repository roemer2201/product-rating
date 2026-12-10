import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorNotice } from '@/components/Feedback';
import { api, errorMessage } from '@/lib/api';
import { strings } from '@/lib/strings';

export function AdminPushPage() {
  const queryClient = useQueryClient();
  const status = useQuery({ queryKey: ['push-admin'], queryFn: api.push.adminStatus });
  const toggle = useMutation({
    mutationFn: api.push.setEnabled,
    onSuccess: (updated) => {
      queryClient.setQueryData(['push-admin'], updated);
      void queryClient.invalidateQueries({ queryKey: ['push-device'] });
    },
  });
  const availability = status.data;
  const error = toggle.error ?? status.error;

  return (
    <section>
      <h1 className="page__title">{strings.push.title}</h1>
      <p className="page__intro">{strings.push.adminIntro}</p>
      {status.isPending && <p role="status">{strings.common.loading}</p>}
      {error && <ErrorNotice message={errorMessage(error)} />}
      {availability && !availability.configured && <p>{strings.push.adminNotConfigured}</p>}
      {availability?.configured && (
        <button
          type="button"
          className="button button--primary"
          disabled={toggle.isPending}
          onClick={() => toggle.mutate(!availability.enabled)}
        >
          {availability.enabled ? strings.push.adminDisable : strings.push.adminEnable}
        </button>
      )}
    </section>
  );
}
