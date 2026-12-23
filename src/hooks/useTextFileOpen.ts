import { onMounted, onUnmounted, ref } from "vue";
import { openTextFileWithPicker, supportsFileSystemAccess } from "@/lib/fileAccess";
import { readTextFile } from "@/lib/fileImport";
import { openTextInNewWorkspace } from "@/lib/fileWorkspace";
import { useToastStore } from "@/stores/toast";

/** 统一文本文件打开入口，供侧栏、命令面板和手机端「更多」共用 */
export function useTextFileOpen() {
  const toast = useToastStore().push;
  const textFileRef = ref<HTMLInputElement | null>(null);

  function setTextFileElement(element: unknown) {
    textFileRef.value = element instanceof HTMLInputElement ? element : null;
  }

  async function openTextFile() {
    if (supportsFileSystemAccess()) {
      const result = await openTextFileWithPicker();
      if (!result.ok) {
        if (!result.cancelled && result.error) toast(result.error);
        return;
      }
      await openTextInNewWorkspace(result.file);
      toast(`已打开「${result.file.name}」`);
      return;
    }
    // 不支持 File System Access 时回退到隐藏 input；必须同步触发以保留用户手势
    textFileRef.value?.click();
  }

  const handleOpenRequest = () => void openTextFile();

  async function onTextFileChange(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const result = await readTextFile(file);
    if (!result.ok) {
      toast(result.error);
      return;
    }
    await openTextInNewWorkspace({ name: file.name, text: result.text });
    toast(`已打开「${file.name}」`);
  }

  onMounted(() => window.addEventListener("ww-open-text-file", handleOpenRequest));
  onUnmounted(() => window.removeEventListener("ww-open-text-file", handleOpenRequest));

  return { setTextFileElement, openTextFile, onTextFileChange };
}
