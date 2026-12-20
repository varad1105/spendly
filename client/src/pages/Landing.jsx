import { Navigate } from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import Loader from "../components/Loader";
import PublicNavbar from "../components/PublicNavbar";
import Hero from "../components/landing/Hero";
import Objectives from "../components/landing/Objectives";
import HowItWorks from "../components/landing/HowItWorks";
import Features from "../components/landing/Features";
import Playground from "../components/landing/Playground";
import CTA from "../components/landing/CTA";
import Footer from "../components/landing/Footer";

const Landing = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return <Loader fullPage label="Checking your session..." />;
  }

  // Logged-in visitors go straight to their dashboard.
  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="min-h-screen bg-page">
      <PublicNavbar />
      <main>
        <Hero />
        <Objectives />
        <HowItWorks />
        <Features />
        <Playground />
        <CTA />
      </main>
      <Footer />
    </div>
  );
};

export default Landing;
