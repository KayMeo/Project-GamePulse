import {
  shallowRef,
  ref,
  onMounted,
  onBeforeUnmount,
} from "vue";

export function useAnalytics<T>(
  loader: (signal: AbortSignal) => Promise<T>
) {
  const data = shallowRef<T | null>(null);
  const loading = ref(true);
  const error = ref<string | null>(null);

  let controller: AbortController | null = null;

  async function load() {
    controller?.abort();

    const current = new AbortController();
    controller = current;

    loading.value = true;
    error.value = null;

    try {
      const result = await loader(current.signal);

      if (!current.signal.aborted) {
        data.value = result;
      }
    } catch (err) {
      if (!current.signal.aborted) {
        error.value =
          err instanceof Error
            ? err.message
            : "Unable to load analytics data.";
      }
    } finally {
      if (controller === current) {
        loading.value = false;
      }
    }
  }

  onMounted(load);

  onBeforeUnmount(() => {
    controller?.abort();
    controller = null;
  });

  return {
    data,
    loading,
    error,
    reload: load,
  };
}