import { readJsonTextFile } from "@/lib/fileImport";
import { useToastStore } from "@/stores/toast";

export type ParsedImport<T> = { ok: true; data: T } | { ok: false; error: string };

/** 统一 JSON 文件读取、解析错误提示与结果分发 */
export function useJsonFileImport<T>(
  parse: (raw: string) => ParsedImport<T>,
  onParsed: (data: T) => void,
) {
  const toast = useToastStore().push;

  return async (file: File) => {
    const read = await readJsonTextFile(file);
    if (!read.ok) {
      toast(read.error);
      return;
    }
    const result = parse(read.text);
    if (!result.ok) {
      toast(result.error);
      return;
    }
    onParsed(result.data);
  };
}
