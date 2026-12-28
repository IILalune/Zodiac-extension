#pragma once
#include "Shape.h"

class Circle : public Shape {
public:
    explicit Circle(double value) : radius(value) {}
    double area() const override;
    void scale(double factor) override;
    double diameter() const;
private:
    double radius;
};
