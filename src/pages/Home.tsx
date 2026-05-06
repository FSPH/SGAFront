import { Navbar } from '@/components/layout/Navbar';
import { HeroSection } from '@/components/home/HeroSection';
import { StatsSection } from '@/components/home/StatsSection';
import { ToolsSection } from '@/components/home/ToolsSection';
import { BenefitsSection } from '@/components/home/BenefitsSection';
import { AboutSection } from '@/components/home/AboutSection';
import { CTASection } from '@/components/home/CTASection';
import { Footer } from '@/components/home/Footer';

export default function Home() {
  return (
    <div className="min-h-screen bg-slate-50 md:pl-64 pt-16 md:pt-0">
      <Navbar />
      
      <main>
        {/* Intro combined with Hero and Stats */}
        <div className="bg-gradient-to-b from-blue-50/50 via-white to-slate-50">
          <HeroSection />
          <StatsSection />
        </div>

        {/* Core System Features */}
        <section id="tools" className="py-12">
          <ToolsSection />
        </section>

        {/* Dark Themed Benefits */}
        <section id="benefits">
          <BenefitsSection />
        </section>

        {/* Detailed About Section */}
        <section id="about" className="py-12">
          <AboutSection />
        </section>

        {/* Final Call to Action */}
        <CTASection />
      </main>

      <Footer />
    </div>
  );
}
