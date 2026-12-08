import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { initKv } from '@/kv';

// โหลดพื้นที่เก็บข้อมูล (IndexedDB) ให้เสร็จก่อน แล้วค่อยโหลดตัวเกม — โมดูลของเกมจะได้อ่านข้อมูลครบตั้งแต่ต้น
initKv()
  .catch(() => { /* ถ้าล้มเหลว kv ถอยไปใช้ localStorage เอง */ })
  .then(async () => {
    const { initCloud } = await import('@/cloud/cloud');
    initCloud();
    const { default: App } = await import('./App.tsx');
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>
    );
  });
