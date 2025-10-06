import React, { useRef, useState } from 'react';
import { Upload, Send } from 'lucide-react';

interface Props {
  onStart: (file: File, code: string, task: string) => void;
}

export const UploadView: React.FC<Props> = ({ onStart }) => {
  const [file, setFile] = useState<File | null>(null);
  const [code, setCode] = useState('');
  const [task, setTask] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      const reader = new FileReader();
      reader.onload = (event) => {
        setCode(event.target?.result as string);
      };
      reader.readAsText(selectedFile);
    }
  };

  const handleSubmit = () => {
    if (file && code && task) {
      onStart(file, code, task);
    }
  };

  return (
  <div className="grid gap-6 md:grid-cols-2">
    {/* Left: Start panel */}
    <div className="card">
      <div className="card-header">
        <h2 className="text-lg font-semibold">Get Started</h2>
        <p className="text-sm text-gray-600">Upload a file and describe your task.</p>
      </div>

      <div className="card-body space-y-4">
        {/* File input */}
        <div className="space-y-2">
          <label htmlFor="codeFile" className="block text-sm font-medium text-gray-700">
            Upload Code File
          </label>

          {/* Truly hidden native input */}
          <input
            id="codeFile"
            ref={fileInputRef}
            type="file"
            onChange={handleFileUpload}
            accept=".cpp,.py,.js,.java,.c,.h,.hpp,.ts,.tsx"
            style={{ display: 'none' }}
          />

          {/* Single visible trigger */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full btn btn-primary justify-center"
            aria-label="Choose a code file to upload"
          >
            <Upload size={20} />
            <span className="truncate max-w-[75%]">
              {file ? file.name : 'Choose File'}
            </span>
          </button>

          <p className="text-xs text-gray-500">
            Accepted: .ts, .tsx, .js, .py, .java, .cpp, .c, .h, .hpp
          </p>
        </div>

        {/* Task textarea */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Task Description
          </label>
          <textarea
            value={task}
            onChange={(e) => setTask(e.target.value)}
            className="textarea"
            rows={3}
            placeholder="e.g., Find errors in the code"
            aria-label="Task description"
          />
          <div className="flex justify-between text-xs text-gray-500">
            <span>Tip: Be specific for better plans.</span>
            <span>{task.length} chars</span>
          </div>
        </div>

        {/* Start */}
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!file || !code || !task}
          className="w-full btn btn-secondary justify-center disabled:opacity-60"
        >
          <Send size={20} />
          Start Analysis
        </button>
      </div>
    </div>

    {/* Right: Tips panel */}
    <div className="card">
      <div className="card-header">
        <h2 className="text-lg font-semibold">Tips</h2>
      </div>
      <div className="card-body text-sm text-gray-700 space-y-3">
        <p className="text-gray-600">
          Clear, specific tasks produce better plans. Example:
        </p>
        <pre className="bg-gray-50 p-3 rounded border text-xs overflow-auto">
Refactor utils/date.ts to remove moment.js, add tests, and keep the API stable.
        </pre>
        <p className="text-gray-600">
          Supported file types: .ts, .tsx, .js, .py, .java, .cpp, .c, .h, .hpp
        </p>
      </div>
    </div>
  </div>
);
};
