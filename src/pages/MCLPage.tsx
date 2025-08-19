import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Scale, Search, BookOpen, AlertCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export default function MCLPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto p-6">
        <div className="flex items-center gap-3 mb-8">
          <Scale className="h-8 w-8 text-primary" />
          <div>
            <h1 className="text-3xl font-bold text-foreground">MCL</h1>
            <p className="text-muted-foreground">Michigan Compiled Laws</p>
          </div>
        </div>

        <div className="grid gap-6">
          {/* Search Section */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Search className="h-5 w-5" />
                Search MCL
              </CardTitle>
              <CardDescription>
                Search through Michigan Compiled Laws and regulations
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex gap-2">
                <Input 
                  placeholder="Search for laws, regulations, or topics..."
                  className="flex-1"
                />
                <Button>Search</Button>
              </div>
            </CardContent>
          </Card>

          {/* Quick Access */}
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            <Card className="hover:shadow-md transition-shadow">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <BookOpen className="h-5 w-5" />
                  Criminal Law
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-3">
                  Access criminal statutes and procedures
                </p>
                <Badge variant="secondary">750+ Sections</Badge>
              </CardContent>
            </Card>

            <Card className="hover:shadow-md transition-shadow">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Scale className="h-5 w-5" />
                  Civil Rights
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-3">
                  Civil rights and discrimination laws
                </p>
                <Badge variant="secondary">37+ Sections</Badge>
              </CardContent>
            </Card>

            <Card className="hover:shadow-md transition-shadow">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <AlertCircle className="h-5 w-5" />
                  Public Safety
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-3">
                  Public safety and emergency management
                </p>
                <Badge variant="secondary">30+ Sections</Badge>
              </CardContent>
            </Card>
          </div>

          {/* Recent Updates */}
          <Card>
            <CardHeader>
              <CardTitle>Recent Updates</CardTitle>
              <CardDescription>
                Latest changes to Michigan Compiled Laws
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="flex justify-between items-start">
                  <div>
                    <h4 className="font-medium">MCL 750.520b - Criminal Sexual Conduct</h4>
                    <p className="text-sm text-muted-foreground">Updated definitions and penalties</p>
                  </div>
                  <Badge variant="outline">Jan 2024</Badge>
                </div>
                <div className="flex justify-between items-start">
                  <div>
                    <h4 className="font-medium">MCL 257.625 - Operating Under Influence</h4>
                    <p className="text-sm text-muted-foreground">Enhanced penalties for repeat offenders</p>
                  </div>
                  <Badge variant="outline">Dec 2023</Badge>
                </div>
                <div className="flex justify-between items-start">
                  <div>
                    <h4 className="font-medium">MCL 333.7403 - Controlled Substances</h4>
                    <p className="text-sm text-muted-foreground">New scheduling classifications</p>
                  </div>
                  <Badge variant="outline">Nov 2023</Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}