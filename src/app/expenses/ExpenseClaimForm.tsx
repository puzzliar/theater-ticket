"use client";

import { useActionState, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { EXPENSE_CATEGORIES, RECEIPT_MAX_BYTES, RECEIPT_MIME_TYPES } from "@/lib/pay/budget";
import { createReceiptUploadUrl, submitExpenseClaim, type SubmitClaimState } from "./actions";

// 一部端末(HEIC等)は file.type が空になるため拡張子から補う
function receiptType(f: File): string {
  if (f.type) return f.type;
  const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
    heic: "image/heic", heif: "image/heif", pdf: "application/pdf",
  };
  return map[ext] ?? "";
}

const inputCls = "mt-1 w-full rounded-lg border border-line-strong bg-surface px-3 py-2";

export default function ExpenseClaimForm({
  productions,
  defaultProductionId,
  today,
}: {
  productions: { id: string; name: string; orgName: string }[];
  defaultProductionId: string | null;
  today: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  // 領収書(任意)を先にStorageへ直接アップロードし、そのパスを付けて申請を送る
  const [state, formAction, pending] = useActionState(
    async (prev: SubmitClaimState, formData: FormData): Promise<SubmitClaimState> => {
      setUploadError(null);
      if (file) {
        setUploading(true);
        try {
          const contentType = receiptType(file);
          const prep = await createReceiptUploadUrl(contentType, file.size);
          if ("error" in prep) return { ok: false, message: prep.error ?? "アップロードに失敗しました" };
          const { error } = await supabaseBrowser()
            .storage.from("py-receipts")
            .uploadToSignedUrl(prep.path, prep.token, file, { contentType });
          if (error) return { ok: false, message: "領収書のアップロードに失敗しました。再度お試しください" };
          formData.set("receipt_path", prep.path);
          formData.set("receipt_name", file.name);
        } finally {
          setUploading(false);
        }
      }
      const result = await submitExpenseClaim(prev, formData);
      if (result.ok) {
        formRef.current?.reset();
        setFile(null);
      }
      return result;
    },
    { ok: false, message: "" },
  );

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    setUploadError(null);
    if (f && !RECEIPT_MIME_TYPES.includes(receiptType(f))) {
      setUploadError("画像(JPEG/PNG/WebP/HEIC)か PDF を選んでください");
      e.target.value = "";
      setFile(null);
      return;
    }
    if (f && f.size > RECEIPT_MAX_BYTES) {
      setUploadError("ファイルサイズは 10MB までです");
      e.target.value = "";
      setFile(null);
      return;
    }
    setFile(f);
  }

  if (productions.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-line-strong p-4 text-sm text-muted">
        申請できる公演がありません。経費を申請できるのは、ZAGUMIスケジュール/シフトで公演のメンバーに入っている人と、座組の管理者です。主催者に、公演への追加を依頼してください。
      </p>
    );
  }

  return (
    <form ref={formRef} action={formAction} className="space-y-3 rounded-xl border border-line bg-surface p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm text-fg-2">
          公演
          <select name="production_id" required className={inputCls} defaultValue={defaultProductionId ?? productions[0]?.id}>
            {productions.map((p) => (
              <option key={p.id} value={p.id}>{p.name}({p.orgName})</option>
            ))}
          </select>
        </label>
        <label className="text-sm text-fg-2">
          費目
          <select name="category" required className={inputCls} defaultValue="">
            <option value="" disabled>選択してください</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="text-sm text-fg-2 sm:col-span-2">
          内容(何に使ったか)
          <input name="description" required placeholder="例: 小道具用の造花・接着剤" className={inputCls} />
        </label>
        <label className="text-sm text-fg-2">
          金額(円・税込)
          <input name="amount" type="number" min={1} step={1} inputMode="numeric" required placeholder="3300" className={inputCls} />
        </label>
        <label className="text-sm text-fg-2">
          支払日
          <input name="spent_on" type="date" required defaultValue={today} className={inputCls} />
        </label>
        <label className="text-sm text-fg-2 sm:col-span-2">
          支払先(任意)
          <input name="payee" placeholder="例: ホームセンター○○店" className={inputCls} />
        </label>
        <label className="text-sm text-fg-2 sm:col-span-2">
          領収書・レシート(任意・画像またはPDF、10MBまで)
          <input
            type="file"
            accept="image/*,application/pdf"
            onChange={onFileChange}
            className="mt-1 block w-full text-sm text-fg-2 file:mr-3 file:rounded-lg file:border-0 file:bg-surface-2 file:px-3 file:py-1.5 file:text-fg"
          />
          {file && <span className="mt-1 block text-xs text-muted">添付: {file.name}</span>}
        </label>
      </div>
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-accent px-4 py-2 font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-50 sm:w-auto"
      >
        {uploading ? "領収書をアップロード中..." : pending ? "送信中..." : "経費を申請する"}
      </button>
      {uploadError && <p className="text-sm text-red-700">{uploadError}</p>}
      {state.message && (
        <p role="status" className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-700"}`}>{state.message}</p>
      )}
    </form>
  );
}
