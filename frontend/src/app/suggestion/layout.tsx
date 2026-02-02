const SuggestionLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <div className="bg-primary-dark relative flex h-dvh max-h-dvh w-full max-w-dvw items-center justify-center p-6">
      {children}
    </div>
  )
}

export default SuggestionLayout
