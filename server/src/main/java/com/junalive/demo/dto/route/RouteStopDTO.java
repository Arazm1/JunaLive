package com.junalive.demo.dto.route;

public record RouteStopDTO(
    String stationCode,
    String arrival,
    String departure,
    boolean arrivalActual,
    boolean departureArrival
) {}
