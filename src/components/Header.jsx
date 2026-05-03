export default function Header({ title }) {
  return (
    <div className="p-4 border-b border-zinc-800 text-lg font-medium">
      {title}
    </div>
  );
}