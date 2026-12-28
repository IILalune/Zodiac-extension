#pragma once
#include "Disk.h"

class Badge : public Disk {
public:
    using Disk::Disk;
    bool engraved() const { return true; }
};
