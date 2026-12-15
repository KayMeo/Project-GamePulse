import { ref, shallowRef, watch, type WatchSource } from 'vue';

/** Trạng thái loading / dữ liệu / lỗi; bỏ qua phản hồi cũ khi bộ lọc đổi nhanh. */
export function useLoad<T>(loader: () => Promise<T>, sources: WatchSource[] = []) {
  const data = shallowRef<T | null>(null);
  const error = ref('');
  const loading = ref(false);
  let latest = 0;

  async function reload() {
    const current = ++latest;
    loading.value = true;
    error.value = '';
    try {
      const result = await loader();
      if (current === latest) data.value = result;
    } catch (caught) {
      if (current === latest) {
        data.value = null;
        error.value = caught instanceof Error ? caught.message : 'Unknown error';
      }
    } finally {
      if (current === latest) loading.value = false;
    }
  }

  watch(sources, reload);
  void reload();
  return { data, error, loading, reload };
}
