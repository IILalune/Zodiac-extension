#pragma once
#include "Shape.h"

class Square : public Shape {
public:
    explicit Square(double value) : side(value) {}
    double area() const override { return side * side; }
    void scale(double factor) override { side *= factor; }
private:
    double side;
};
