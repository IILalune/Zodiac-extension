#pragma once

class Shape {
public:
    virtual ~Shape() = default;
    virtual double area() const = 0;
    virtual void scale(double factor) = 0;
    virtual bool visible() const { return true; }
};
