export default function Loading() {
  return (
    <div className="flex-1 flex items-center justify-center h-full min-h-screen">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-3 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
        <span className="text-sm text-gray-400">Carregando...</span>
      </div>
    </div>
  );
}
