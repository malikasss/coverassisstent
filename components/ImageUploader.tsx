import React from 'react';

interface ImageUploaderProps {
  label: string;
  onImageSelected: (base64: string) => void;
  currentImage: string | null;
  className?: string;
}

const ImageUploader: React.FC<ImageUploaderProps> = ({ label, onImageSelected, currentImage, className }) => {
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        onImageSelected(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <span className="text-sm font-medium text-zinc-400">{label}</span>
      <div className="relative group cursor-pointer border border-dashed border-zinc-700 rounded-lg hover:border-indigo-500 transition-colors bg-zinc-900 overflow-hidden h-32 flex items-center justify-center">
        <input 
          type="file" 
          accept="image/*" 
          onChange={handleFileChange}
          className="absolute inset-0 opacity-0 cursor-pointer z-10"
        />
        {currentImage ? (
          <img src={currentImage} alt="Preview" className="w-full h-full object-cover opacity-60 group-hover:opacity-40 transition-opacity" />
        ) : (
          <div className="flex flex-col items-center gap-2 text-zinc-500">
             <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />
             </svg>
             <span className="text-xs">Click or Drop</span>
          </div>
        )}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-0 group-hover:opacity-100 text-white font-medium">
            Change Image
        </div>
      </div>
    </div>
  );
};

export default ImageUploader;
