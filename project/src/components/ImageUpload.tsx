import { useRef, useState, type ReactNode } from "react";
import { Upload, X, Crop } from "lucide-react";
import { prepareImage, AnimatedImageError, MAX_ANIM_BYTES, WARN_ANIM_BYTES, isAnimatedImage, fileToBase64 } from "@/storage";
import { ImageCropDialog } from "@/components/ImageCropDialog";

interface Props {
  image: string;
  onChange: (img: string) => void;
  className?: string;
  rounded?: string;
  placeholder?: string;
  children?: ReactNode;
  aspect?: number;      // กว้าง/สูง ของกรอบรูปที่ใช้จริง — ถ้าใส่ จะเปิดหน้าต่างปรับตำแหน่ง/ซูม/หมุนรูปให้ก่อนบันทึก (รูป GIF/เคลื่อนไหวใช้ต้นฉบับ ไม่ครอป)
  cropTitle?: string;
}

export function ImageUpload({ image, onChange, className = "", rounded = "rounded-lg", placeholder = "อัปโหลดรูป", children, aspect, cropTitle }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const canRecrop = !!aspect && /^data:image\/jpe?g/.test(image); // รูปนิ่งที่ย่อเป็น JPEG แล้วเท่านั้น (รูปเคลื่อนไหวเก็บเป็นไฟล์เดิม ไม่ครอป)

  return (
    <div className={`relative group ${className}`}>
      {image ? (
        <>
          <img src={image} alt="" className={`w-full h-full object-cover ${rounded}`} />
          {/^data:image\/gif/.test(image) && (
            <span className="absolute left-1 top-1 bg-fuchsia-600/90 text-white text-[10px] font-bold px-1.5 rounded pointer-events-none" title="รูปเคลื่อนไหว (GIF)">GIF</span>
          )}
          {canRecrop && (
            <button
              onClick={(e) => { e.stopPropagation(); setCropSrc(image); }}
              title="ปรับตำแหน่ง / ซูม / หมุนรูป"
              className="absolute top-1 left-1 bg-cyan-600/90 hover:bg-cyan-500 text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition"
            >
              <Crop size={12} />
            </button>
          )}
          <button
            onClick={(e) => { e.stopPropagation(); onChange(""); }}
            className="absolute top-1 right-1 bg-red-600/80 hover:bg-red-600 text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition"
          >
            <X size={12} />
          </button>
        </>
      ) : (
        <button
          onClick={() => ref.current?.click()}
          className={`w-full h-full border-2 border-dashed border-slate-600 hover:border-cyan-400 hover:bg-slate-800/50 flex flex-col items-center justify-center text-slate-500 hover:text-cyan-400 transition ${rounded}`}
        >
          <Upload size={20} />
          <span className="text-xs mt-1">{placeholder}</span>
        </button>
      )}
      {image && children}
      <input
        ref={ref}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (file) {
            try {
              // มีกรอบกำหนด + เป็นรูปนิ่ง: เปิดหน้าต่างให้เลือกตำแหน่ง/ซูม/หมุนก่อน (GIF/รูปเคลื่อนไหวข้ามขั้นนี้ ใช้ต้นฉบับ)
              const anim = isAnimatedImage(new Uint8Array(await file.arrayBuffer()));
              // GIF ใหญ่ (เกิน 20 MB แต่ไม่เกินเพดาน) ใช้ได้ แต่กินแรมและทำให้บันทึกการ์ดช้าลง — ถามยืนยันก่อน
              if (anim && file.size > WARN_ANIM_BYTES && file.size <= MAX_ANIM_BYTES) {
                const mb = (file.size / 1048576).toFixed(1);
                if (!window.confirm(`ไฟล์ GIF นี้ใหญ่ ${mb} MB\n\nใช้ได้ แต่จะกินแรมมาก (ประมาณ ${(file.size * 2.7 / 1048576).toFixed(0)} MB ในเบราว์เซอร์) และทำให้บันทึก/เปิดเกมช้าลง โดยเฉพาะบนมือถือ\nแนะนำให้ย่อไฟล์ก่อน (เช่นที่ ezgif.com)\n\nกด OK = ใช้ไฟล์นี้ต่อ / Cancel = ยกเลิก`)) { e.target.value = ""; return; }
              }
              if (aspect && !anim) {
                setCropSrc(await fileToBase64(file));
                e.target.value = "";
                return;
              }
              const r = await prepareImage(file);
              onChange(r.data);
            } catch (err) {
              if (err instanceof AnimatedImageError) {
                // รูปเคลื่อนไหวใหญ่เกิน/พื้นที่ไม่พอ: ถามว่าจะใช้เฟรมแรกเป็นภาพนิ่งแทนไหม
                const msg = err.kind === "too-big"
                  ? `ไฟล์ GIF/รูปเคลื่อนไหวใหญ่เกินไป (${err.detail})\n\nแนะนำ: ย่อไฟล์ให้ไม่เกิน ${(MAX_ANIM_BYTES / 1048576).toFixed(1)} MB (ลดขนาดภาพ/จำนวนเฟรม เช่นที่ ezgif.com)\n\nกด OK = ใช้เฟรมแรกเป็นภาพนิ่งแทน / Cancel = ยกเลิก`
                  : `${err.detail}\n\nกด OK = ใช้เฟรมแรกเป็นภาพนิ่งแทน / Cancel = ยกเลิก`;
                if (window.confirm(msg)) {
                  try { onChange((await prepareImage(file, { forceStatic: true })).data); } catch { alert("อ่านรูปไม่ได้ ลองใช้ไฟล์รูปอื่น"); }
                }
              } else {
                alert("อ่านรูปไม่ได้ ลองใช้ไฟล์รูปอื่น (jpg/png/gif)");
              }
            }
          }
          e.target.value = "";
        }}
      />
      {cropSrc && aspect && (
        <ImageCropDialog
          src={cropSrc}
          aspect={aspect}
          title={cropTitle ?? "ปรับรูป — เลือกส่วนที่จะใช้"}
          onCancel={() => setCropSrc(null)}
          onDone={d => { setCropSrc(null); onChange(d); }}
        />
      )}
    </div>
  );
}
