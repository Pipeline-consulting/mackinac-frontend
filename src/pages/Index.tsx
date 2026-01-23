
const Index = () => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center">
        <h1 className="text-4xl font-bold mb-4">Welcome to RegSense</h1>
        <p className="text-xl text-foreground/80">Your regulatory monitoring application</p>
        <div className="mt-8 flex justify-center gap-4">
          <a 
            href="/login" 
            className="px-6 py-3 rounded-md bg-primary text-primary-foreground font-medium hover:bg-primary/90 transition-colors"
          >
            Login
          </a>
          <a 
            href="/library" 
            className="px-6 py-3 rounded-md border border-input bg-background text-foreground font-medium hover:bg-secondary transition-colors"
          >
            Browse Regulations
          </a>
        </div>
      </div>
    </div>
  );
};

export default Index;
